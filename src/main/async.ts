/**
 * The options of `createAsyncCache`.
 */
export type AsyncCacheOptions = {
    /**
     * How long a loaded value stays fresh, in milliseconds (`0` reloads it on every call,
     * `Infinity` keeps it until `invalidate` is called).
     */
    ttlMs: number

    /**
     * Whether a failed refresh resolves with the last loaded value instead of rejecting, when there is one
     * (optional, defaults to false).
     */
    serveStaleOnError?: boolean
}

/**
 * A cache holding one asynchronously loaded value, as returned by `createAsyncCache`.
 */
export type AsyncCache<T> = {
    /**
     * Returns the value while it's fresh, otherwise loads it, concurrent callers sharing a single load.
     */
    get: () => Promise<T>

    /**
     * Forgets the value, a load already in flight still resolves its callers but no longer fills the cache.
     */
    invalidate: () => void
}

/**
 * Waits for a number of milliseconds.
 * @param ms The number of milliseconds to wait, a negative or NaN one waiting none.
 */
export function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms > 0 ? ms : 0))
}

/**
 * Computes an exponential backoff delay, `baseMs` doubled on each attempt after the first, capped at `maxMs`.
 * @param attempt The attempt number, starting at 1 (anything lower, or NaN, counts as 1).
 * @param baseMs The delay of the first attempt, in milliseconds.
 * @param maxMs The maximum delay, in milliseconds.
 * @returns The delay in milliseconds, `baseMs * 2 ** (attempt - 1)` capped at `maxMs`.
 */
export function getBackoffDelay(attempt: number, baseMs: number, maxMs: number): number {
    if (!(baseMs >= 0) || !(maxMs >= 0)) {
        throw new RangeError(`The backoff delays must be non-negative numbers, got ${baseMs} and ${maxMs}`)
    }

    // Capped so that "2 ** exponent" stays finite, as "0 * Infinity" would be NaN
    const exponent = Math.min(attempt > 1 ? attempt - 1 : 0, 1023)

    return Math.min(baseMs * 2 ** exponent, maxMs)
}

/**
 * Maps items through an async function with at most `limit` calls in flight, each finished call starting the next item.
 * The first rejection stops new items from starting and rejects the whole map with its error.
 * @param items The items to map.
 * @param limit The maximum number of calls in flight, at least 1 (a fractional one is floored, `Infinity` runs all).
 * @param mapper The function mapping an item, called with the item and its index.
 * @returns The mapped values, in the order of the items.
 */
export async function mapWithConcurrency<T, R>(
    items: readonly T[],
    limit: number,
    mapper: (item: T, index: number) => R | Promise<R>,
): Promise<R[]> {
    // Clamping it instead would hide a misconfiguration (and treat a "0 means unlimited" convention as 1)
    if (!(limit >= 1)) throw new RangeError(`The concurrency limit must be at least 1, got ${limit}`)

    const results: R[] = new Array(items.length)
    let nextIndex = 0
    let hasFailed = false

    /**
     * Maps the next pending item until none is left, or until any call has failed.
     */
    async function runWorker(): Promise<void> {
        while (!hasFailed && nextIndex < items.length) {
            const index = nextIndex++

            try {
                results[index] = await mapper(items[index], index)
            } catch (error) {
                hasFailed = true
                throw error
            }
        }
    }

    await Promise.all(Array.from({ length: Math.min(Math.floor(limit), items.length) }, runWorker))

    return results
}

/**
 * Creates a cache around an async loader, the value being reloaded once its TTL has elapsed. A failed load caches
 * nothing and rejects, unless `serveStaleOnError` is set and a previous value is held.
 * @param loader The function loading the value.
 * @param options The options of the cache.
 * @returns The cache, with its `get` and `invalidate` functions.
 */
export function createAsyncCache<T>(loader: () => Promise<T>, options: AsyncCacheOptions): AsyncCache<T> {
    if (!(options.ttlMs >= 0)) {
        throw new RangeError(`The TTL must be a non-negative number of milliseconds, got ${options.ttlMs}`)
    }

    let entry: { value: T; expiresAt: number } | null = null
    let pendingLoad: Promise<T> | null = null

    // Bumped by "invalidate", a load started under an older generation never fills the cache
    let generation = 0

    /**
     * Runs the loader, caching its value unless `invalidate` was called since the load started.
     * @param loadGeneration The generation the load started under.
     * @returns The loaded value, or the stale one when the load failed and `serveStaleOnError` is set.
     */
    async function runLoader(loadGeneration: number): Promise<T> {
        try {
            const value = await loader()
            if (loadGeneration === generation) {
                entry = {
                    value,
                    expiresAt: Date.now() + options.ttlMs,
                }
            }

            return value
        } catch (error) {
            // The expired entry is kept as is, so the next call tries to load the value again
            if (options.serveStaleOnError && entry) return entry.value
            throw error
        }
    }

    /**
     * Returns the value while it's fresh, otherwise joins the load in flight, or starts one.
     * @returns The value.
     */
    function get(): Promise<T> {
        if (entry && Date.now() < entry.expiresAt) return Promise.resolve(entry.value)
        if (pendingLoad) return pendingLoad

        const load = runLoader(generation)
        pendingLoad = load

        /**
         * Lets the next call start a new load, unless "invalidate" already let go of this one.
         */
        function releaseLoad() {
            if (pendingLoad === load) pendingLoad = null
        }

        // Both branches handled, so this chain never reports an unhandled rejection of its own
        load.then(releaseLoad, releaseLoad)

        return load
    }

    /**
     * Forgets the value (no stale value is served afterwards) and detaches the load in flight from the cache.
     */
    function invalidate() {
        generation++
        entry = null
        pendingLoad = null
    }

    return {
        get,
        invalidate,
    }
}

/**
 * A function running a task once the previous task of the same key is done.
 */
export type KeyedLock<Key> = <Result>(key: Key, task: () => Promise<Result> | Result) => Promise<Result>

/**
 * Creates a keyed lock: tasks of the same key run one at a time in call order, a failed task
 * not blocking the next one, while tasks of different keys run concurrently.
 * @returns The function running a task under the lock of its key.
 */
export function createKeyedLock<Key = string>(): KeyedLock<Key> {
    const lastTasks = new Map<Key, Promise<unknown>>()

    return async <Result>(key: Key, task: () => Promise<Result> | Result): Promise<Result> => {
        const previousTask = lastTasks.get(key) ?? Promise.resolve()
        const nextTask = previousTask.catch(() => undefined).then(() => task())
        lastTasks.set(key, nextTask)

        try {
            return await nextTask
        } finally {
            // Forget the key once its last task is done, so the map only holds the keys in use
            if (lastTasks.get(key) === nextTask) lastTasks.delete(key)
        }
    }
}
