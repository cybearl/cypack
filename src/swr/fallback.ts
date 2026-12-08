import superjson from "superjson"
import { type Key, unstable_serialize } from "swr"
import { nextLogger } from "@/main/nextLogger"

/**
 * An entry of the SWR fallback: the SWR key of a hook along with the data preloaded for it.
 */
export type SwrFallbackEntry = readonly [key: Key, data: unknown]

/**
 * Runs a query preloading a page's data on the server, a failure only meaning that the page fetches
 * that data itself, so the error is reported instead of thrown.
 * @param name The name of the data, for the default report.
 * @param query The query.
 * @param onError Called with the error when the query fails (optional, defaults to a "nextLogger" warning).
 * @returns The data, `undefined` when the query failed.
 */
export async function preloadQuery<Data>(
    name: string,
    query: () => Promise<Data>,
    onError?: (error: unknown) => void,
): Promise<Data | undefined> {
    try {
        return await query()
    } catch (error) {
        if (onError) onError(error)
        else nextLogger.warn(`Failed to preload "${name}": ${error instanceof Error ? error.message : String(error)}`)

        return undefined
    }
}

/**
 * Serializes data preloaded on the server as SWR's fallback, keyed like the hooks' SWR keys, into a string
 * that a page prop can hold (dates, maps and sets included, through superjson).
 * @param entries The SWR key of each hook and its data, `undefined` data and disabled keys being left out.
 * @returns The serialized fallback, for `parseSwrFallback`.
 */
export function serializeSwrFallback(entries: readonly SwrFallbackEntry[]): string {
    const fallback: Record<string, unknown> = {}

    for (const [key, data] of entries) {
        const serializedKey = unstable_serialize(key)

        // A disabled key (null, false...) serializes to an empty string, no hook ever reads it
        if (serializedKey !== "" && data !== undefined) fallback[serializedKey] = data
    }

    return superjson.stringify(fallback)
}

/**
 * Parses the SWR fallback serialized by `serializeSwrFallback`, for the `fallback` option of "SWRConfig".
 * @param serializedFallback The serialized fallback.
 * @returns The fallback, by serialized SWR key.
 */
export function parseSwrFallback(serializedFallback: string): Record<string, unknown> {
    return superjson.parse<Record<string, unknown>>(serializedFallback)
}

/**
 * Checks whether an SWR resource is loading with nothing to show yet, unlike SWR's own `isLoading`,
 * which stays `true` while the fallback data is shown and refreshed.
 * @param swr The SWR response, or anything holding its `isLoading` and `data`.
 * @returns Whether it's loading for the first time.
 */
export function isFirstLoad(swr: { isLoading: boolean; data: unknown }): boolean {
    return swr.isLoading && swr.data === undefined
}
