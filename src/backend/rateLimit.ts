/**
 * The options of `createFixedWindowLimiter`.
 */
export type FixedWindowLimiterOptions = {
    /**
     * The length of a window in milliseconds, each key's window starting at its first hit.
     */
    windowMs: number

    /**
     * The most hits allowed per key and window (at least 1).
     */
    max: number

    /**
     * Returns the current time in milliseconds, to be replaced in tests
     * (optional, defaults to `performance.now`, which never goes backwards).
     */
    now?: () => number
}

/**
 * Where a key stands in its current window.
 */
export type FixedWindowLimiterResult = {
    /**
     * Whether the hit was allowed (for `hit`), or whether a hit would be (for `check`).
     */
    allowed: boolean

    /**
     * How many more hits the key is allowed in its current window.
     */
    remaining: number

    /**
     * How long until the key's window ends and its hits are forgotten, 0 when allowed (e.g. for "Retry-After").
     */
    retryAfterMs: number
}

/**
 * An in-memory fixed-window rate limiter, counting the hits of each key (e.g. an IP) per window.
 */
export type FixedWindowLimiter = {
    /**
     * Records a hit for a key.
     * @param key The key (e.g. an IP).
     * @returns Whether this hit is within the limit, and where the key now stands.
     */
    hit: (key: string) => FixedWindowLimiterResult

    /**
     * Checks where a key stands without recording a hit.
     * @param key The key (e.g. an IP).
     * @returns Whether a hit would be allowed, and where the key stands.
     */
    check: (key: string) => FixedWindowLimiterResult

    /**
     * The number of keys tracked, those whose window ended being forgotten.
     */
    readonly size: number
}

/**
 * The hits of a key in its current window.
 */
type WindowEntry = {
    /**
     * The number of hits in the window.
     */
    count: number

    /**
     * When the window started, in milliseconds.
     */
    startedAt: number
}

/**
 * Creates an in-memory fixed-window rate limiter, keys being forgotten once their window ends, so its memory
 * only holds the keys hit in the last window (kept per process, reset on restart).
 * @param options The window, the most hits per window and the clock.
 * @returns The limiter.
 */
export function createFixedWindowLimiter(options: FixedWindowLimiterOptions): FixedWindowLimiter {
    if (!Number.isFinite(options.windowMs) || options.windowMs <= 0) {
        throw new RangeError(`The window must be a positive number of milliseconds, got ${options.windowMs}`)
    }

    if (!Number.isInteger(options.max) || options.max < 1) {
        throw new RangeError(`The most hits per window must be a positive integer, got ${options.max}`)
    }

    const getNow = options.now ?? (() => performance.now())

    // Each new window is (re)inserted last, so the entries stay sorted by start and the expired ones come first
    const entries = new Map<string, WindowEntry>()

    /**
     * Forgets the keys whose window ended, stopping at the first one still running.
     * @param now The current time.
     */
    const sweep = (now: number) => {
        for (const [key, entry] of entries) {
            if (now - entry.startedAt < options.windowMs) break
            entries.delete(key)
        }
    }

    /**
     * Gets the entry of a key whose window is still running, forgetting it otherwise.
     * @param key The key.
     * @param now The current time.
     * @returns The entry, `undefined` when the key has no running window.
     */
    const getRunningEntry = (key: string, now: number): WindowEntry | undefined => {
        const entry = entries.get(key)
        if (!entry || now - entry.startedAt < options.windowMs) return entry

        // Only reached with a clock that went backwards, which can leave an expired entry behind a running one
        entries.delete(key)

        return undefined
    }

    /**
     * Describes where a key stands.
     * @param entry The key's entry.
     * @param allowed Whether the hit is (or would be) allowed.
     * @param now The current time.
     * @returns The result.
     */
    const toResult = (entry: WindowEntry, allowed: boolean, now: number): FixedWindowLimiterResult => ({
        allowed,
        remaining: Math.max(0, options.max - entry.count),
        retryAfterMs: allowed ? 0 : Math.max(0, entry.startedAt + options.windowMs - now),
    })

    return {
        hit: key => {
            const now = getNow()
            sweep(now)

            let entry = getRunningEntry(key, now)
            if (!entry) {
                entry = {
                    count: 0,
                    startedAt: now,
                }

                entries.set(key, entry)
            }

            entry.count++

            return toResult(entry, entry.count <= options.max, now)
        },
        check: key => {
            const now = getNow()
            sweep(now)

            const entry = getRunningEntry(key, now)
            if (!entry) {
                return {
                    allowed: true,
                    remaining: options.max,
                    retryAfterMs: 0,
                }
            }

            return toResult(entry, entry.count < options.max, now)
        },
        get size() {
            sweep(getNow())
            return entries.size
        },
    }
}
