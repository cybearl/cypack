/**
 * The request header through which the security proxy hands the nonce of the page over to the app.
 */
export const NONCE_HEADER_NAME = "x-nonce"

/**
 * Headers read through a `get` method, such as the Fetch API's `Headers`.
 */
type FetchLikeHeaders = {
    /**
     * Reads the value of a header.
     * @param name The name of the header, case-insensitive.
     * @returns The value of the header, `null` when it isn't set.
     */
    get(name: string): string | null
}

/**
 * Headers held in a plain object keyed by lowercased name, such as Node.js' `IncomingHttpHeaders`.
 */
type NodeLikeHeaders = Record<string, string | string[] | undefined>

/**
 * Reads the nonce set by the security proxy from the headers of a request, either Node.js headers
 * (e.g. `ctx.req?.headers` in `getInitialProps`) or Fetch API headers (e.g. `await headers()`).
 * @param headers The headers of the request, if any (e.g. none while `getInitialProps` runs in the browser).
 * @returns The nonce, or `undefined` when the request has none.
 */
export function getNonce(headers: FetchLikeHeaders | NodeLikeHeaders | null | undefined): string | undefined {
    if (!headers) return undefined
    if (typeof headers.get === "function") return (headers as FetchLikeHeaders).get(NONCE_HEADER_NAME) ?? undefined

    const value = (headers as NodeLikeHeaders)[NONCE_HEADER_NAME]

    return Array.isArray(value) ? value[0] : value
}
