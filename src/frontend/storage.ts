/**
 * Validates a value read from the storage, returning it typed, or `undefined` when it isn't valid.
 */
export type StorageParser<T> = (stored: unknown) => T | undefined

/**
 * The options of `pushRecentItem`.
 */
export type PushRecentItemOptions<T> = {
    /**
     * Validates each stored item and the pushed one, which it can also normalize so equal items compare alike
     * (e.g. "#FFF" and "#ffffff").
     */
    parse: StorageParser<T>

    /**
     * The most items kept, the oldest ones being dropped past it.
     */
    maxCount: number
}

/**
 * Gets the browser's local storage, if there's one and it can be accessed (browsers can block it).
 * @returns The local storage, `undefined` on the server or when it's blocked.
 */
function getLocalStorage(): Storage | undefined {
    try {
        return typeof window === "undefined" ? undefined : window.localStorage
    } catch {
        return undefined
    }
}

/**
 * Runs a parser on a value, a parser that throws counting as one that rejects it.
 * @param parse The parser.
 * @param stored The value.
 * @returns The parsed value, `undefined` when it isn't valid.
 */
function parseSafely<T>(parse: StorageParser<T>, stored: unknown): T | undefined {
    try {
        return parse(stored)
    } catch {
        return undefined
    }
}

/**
 * Reads a JSON value from the local storage and validates it, without ever throwing.
 * @param key The storage key.
 * @param parse Validates the parsed JSON, returning `undefined` when it isn't valid (or throwing).
 * @returns The value, `undefined` when it's missing, invalid, or the storage can't be read (e.g. on the server).
 */
export function readStorage<T>(key: string, parse: StorageParser<T>): T | undefined {
    let stored: unknown

    try {
        const rawValue = getLocalStorage()?.getItem(key)
        if (rawValue === null || rawValue === undefined) return undefined

        stored = JSON.parse(rawValue)
    } catch {
        return undefined
    }

    return parseSafely(parse, stored)
}

/**
 * Writes a value to the local storage as JSON, without ever throwing, `undefined` removing the key instead.
 * @param key The storage key.
 * @param value The value, which must survive `JSON.stringify`.
 * @returns Whether it was written, `false` when the storage is missing, blocked or full, or the value isn't serializable.
 */
export function writeStorage(key: string, value: unknown): boolean {
    try {
        const storage = getLocalStorage()
        if (!storage) return false

        if (value === undefined) {
            storage.removeItem(key)
            return true
        }

        const serializedValue = JSON.stringify(value)
        if (serializedValue === undefined) return false

        storage.setItem(key, serializedValue)

        return true
    } catch {
        return false
    }
}

/**
 * Validates a stored number strictly: only a finite JSON number passes, so "1.5" reads as 1.5
 * and "12abc" or "NaN" are rejected (where `parseInt` would read 1 and 12).
 * @param stored The parsed JSON value.
 * @returns The number, `undefined` when it isn't a finite number.
 */
export function parseFiniteNumber(stored: unknown): number | undefined {
    return typeof stored === "number" && Number.isFinite(stored) ? stored : undefined
}

/**
 * Reads a most-recent-first list from the local storage, dropping the items `parse` rejects.
 * @param key The storage key.
 * @param parse Validates each stored item.
 * @returns The valid items, the latest first, an empty list when it's missing or the storage can't be read.
 */
export function getRecentItems<T>(key: string, parse: StorageParser<T>): T[] {
    const storedItems = readStorage(key, (stored): unknown[] | undefined =>
        Array.isArray(stored) ? stored : undefined,
    )

    if (!storedItems) return []

    return storedItems.map(stored => parseSafely(parse, stored)).filter((item): item is T => item !== undefined)
}

/**
 * Puts an item first in a most-recent-first list of the local storage (moved there if it's already in it,
 * compared through `JSON.stringify`), the oldest items being dropped past `maxCount`.
 * @param key The storage key.
 * @param item The item, run through `parse` like a stored one, nothing being written when it rejects it.
 * @param options The parser and the most items kept.
 * @returns The updated list, also when the storage couldn't be written (e.g. to keep showing it).
 */
export function pushRecentItem<T>(key: string, item: unknown, options: PushRecentItemOptions<T>): T[] {
    const recentItems = getRecentItems(key, options.parse)

    const parsedItem = parseSafely(options.parse, item)
    if (parsedItem === undefined) return recentItems

    const itemKey = JSON.stringify(parsedItem)
    const updatedItems = [parsedItem, ...recentItems.filter(recentItem => JSON.stringify(recentItem) !== itemKey)]
    const trimmedItems = updatedItems.slice(0, Math.max(0, options.maxCount))

    writeStorage(key, trimmedItems)

    return trimmedItems
}
