/**
 * Matches a path made of a URL scheme and its slashes only (e.g. "https://" or "file:///"), whose slashes must stay.
 */
const SCHEME_ONLY_REGEX = /^[a-z][a-z\d+.-]*:\/*$/i

/**
 * The options of `fetchWithTimeout`, those of `fetch` plus the timeout.
 */
export type FetchWithTimeoutInit = RequestInit & {
    /**
     * How long the request may take in milliseconds, reading the response's body included, before it's aborted
     * with a "TimeoutError" `DOMException`.
     */
    timeoutMs: number
}

/**
 * The details of a request answered with a non-2xx status, as carried by an `HttpResponseError`.
 */
export type HttpResponseErrorDetails = {
    /**
     * The method of the request, uppercase (e.g. "GET").
     */
    method: string

    /**
     * The URL the request was sent to.
     */
    url: string

    /**
     * The status code of the response (e.g. 404).
     */
    status: number

    /**
     * The status text of the response (e.g. "Not Found"), often empty over HTTP/2.
     */
    statusText: string

    /**
     * The body of the response as text (e.g. a JSON error message to parse), `null` when it couldn't be read.
     */
    body: string | null
}

/**
 * The error thrown by `fetchWithTimeout` when a request is answered with a non-2xx status.
 */
export class HttpResponseError extends Error {
    /**
     * The method of the request, uppercase (e.g. "GET").
     */
    readonly method: string

    /**
     * The URL the request was sent to.
     */
    readonly url: string

    /**
     * The status code of the response (e.g. 404).
     */
    readonly status: number

    /**
     * The status text of the response (e.g. "Not Found"), often empty over HTTP/2.
     */
    readonly statusText: string

    /**
     * The body of the response as text (e.g. a JSON error message to parse), `null` when it couldn't be read.
     */
    readonly body: string | null

    /**
     * Creates the error, its message giving the request without its query string or hash (which may hold
     * tokens that would end up in logs) and the status, but not the body (which may be large).
     * @param details The details of the request and its response.
     */
    constructor(details: HttpResponseErrorDetails) {
        const status = details.statusText ? `${details.status} ${details.statusText}` : `${details.status}`
        const urlWithoutQuery = details.url.split(/[?#]/, 1)[0]
        super(`${details.method} ${urlWithoutQuery} was answered with ${status}`)

        this.name = "HttpResponseError"
        this.method = details.method
        this.url = details.url
        this.status = details.status
        this.statusText = details.statusText
        this.body = details.body
    }
}

/**
 * Splits a URL, or a part of one, into its path, its query string (without the "?") and its hash (with the "#").
 * @param segment The URL, or the part of one.
 * @returns The path, the query string and the hash, each empty when missing.
 */
function splitUrlSegment(segment: string): { path: string; query: string; hash: string } {
    const hashIndex = segment.indexOf("#")
    const beforeHash = hashIndex === -1 ? segment : segment.slice(0, hashIndex)
    const queryIndex = beforeHash.indexOf("?")

    return {
        path: queryIndex === -1 ? beforeHash : beforeHash.slice(0, queryIndex),
        query: queryIndex === -1 ? "" : beforeHash.slice(queryIndex + 1),
        hash: hashIndex === -1 ? "" : segment.slice(hashIndex),
    }
}

/**
 * Joins paths onto a base URL with exactly one slash at each join, leaving the rest of each part untouched (the
 * protocol's "//" included). Query strings move after the path and are merged with "&", the last hash is kept.
 * @param base The base URL or path (e.g. "https://example.com/api/" or "/").
 * @param paths The paths to join onto it, empty ones being skipped (not encoded, encode them beforehand if needed).
 * @returns The joined URL.
 */
export function joinUrl(base: string, ...paths: string[]): string {
    const parts = [base, ...paths].filter(part => part !== "").map(splitUrlSegment)
    const queries: string[] = []
    let path = ""
    let hash = ""

    for (const [index, part] of parts.entries()) {
        if (part.query) queries.push(part.query)
        if (part.hash) hash = part.hash

        if (index === 0) {
            path = part.path
        } else if (part.path) {
            const joinedPath = part.path.replace(/^\/+/, "")
            path = SCHEME_ONLY_REGEX.test(path) ? `${path}${joinedPath}` : `${path.replace(/\/+$/, "")}/${joinedPath}`
        }
    }

    return `${path}${queries.length > 0 ? `?${queries.join("&")}` : ""}${hash}`
}

/**
 * Fetches a resource with the global `fetch`, aborting it after a timeout (combined with `init.signal` when given),
 * and throws an `HttpResponseError` holding the response's body when it's answered with a non-2xx status.
 * @param url The URL of the resource.
 * @param init The options of `fetch`, plus the timeout.
 * @returns The response, its status being 2xx.
 */
export async function fetchWithTimeout(url: string | URL, init: FetchWithTimeoutInit): Promise<Response> {
    const timeoutSignal = AbortSignal.timeout(init.timeoutMs)

    // The extra "timeoutMs" property is ignored by "fetch"
    const response = await fetch(url, {
        ...init,
        signal: init.signal ? AbortSignal.any([init.signal, timeoutSignal]) : timeoutSignal,
    })

    if (!response.ok) {
        // Read whole, it releases the connection and often says why the request was refused
        const body = await response.text().catch(() => null)

        throw new HttpResponseError({
            method: (init.method ?? "GET").toUpperCase(),
            url: String(url),
            status: response.status,
            statusText: response.statusText,
            body,
        })
    }

    return response
}
