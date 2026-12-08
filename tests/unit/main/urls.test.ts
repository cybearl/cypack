import { afterEach, describe, expect, test, vi } from "vitest"
import { fetchWithTimeout, HttpResponseError, joinUrl } from "@/main/urls"

/**
 * Replaces the global "fetch" with a mock answering every request with a copy of the given response.
 * @param body The body of the response.
 * @param init The status and headers of the response.
 * @returns The mock.
 */
function mockFetch(body: string | null, init?: ResponseInit) {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(body, init))
    vi.stubGlobal("fetch", fetchMock)

    return fetchMock
}

/**
 * Replaces the global "fetch" with a mock that never answers, only rejecting with the reason of its signal's abort.
 * @returns The mock.
 */
function mockHangingFetch() {
    const fetchMock = vi.fn(
        (_url: string | URL | Request, init?: RequestInit) =>
            new Promise<Response>((_resolve, reject) => {
                init?.signal?.addEventListener("abort", () => reject(init.signal?.reason))
            }),
    )
    vi.stubGlobal("fetch", fetchMock)

    return fetchMock
}

describe("urls", () => {
    describe("joinUrl", () => {
        test("It should join with exactly one slash whether the parts have slashes or not", () => {
            expect(joinUrl("https://example.com/", "/api")).toBe("https://example.com/api")
            expect(joinUrl("https://example.com", "api")).toBe("https://example.com/api")
            expect(joinUrl("https://example.com///", "///api")).toBe("https://example.com/api")
        })

        test("It should join several paths", () => {
            expect(joinUrl("https://example.com/", "/api/", "/websites/", "abc")).toBe(
                "https://example.com/api/websites/abc",
            )
        })

        test("It should replace the source pattern of appending a constant path to an env base URL", () => {
            const base = "http://waas-dashboard:3000/"
            expect(joinUrl(base, "/api/internal/sites", "my-site")).toBe(
                "http://waas-dashboard:3000/api/internal/sites/my-site",
            )
        })

        test("It should keep the protocol's double slash, and the double slashes inside a part", () => {
            expect(joinUrl("https://example.com", "a//b")).toBe("https://example.com/a//b")
            expect(joinUrl("//cdn.example.com/", "/file.js")).toBe("//cdn.example.com/file.js")
        })

        test("It should keep the slashes of a base made of a scheme only", () => {
            expect(joinUrl("https://", "/example.com", "api")).toBe("https://example.com/api")
            expect(joinUrl("file:///", "etc/hosts")).toBe("file:///etc/hosts")
        })

        test("It should keep the trailing slash of the last path", () => {
            expect(joinUrl("https://example.com", "folder/")).toBe("https://example.com/folder/")
            expect(joinUrl("https://example.com", "/")).toBe("https://example.com/")
        })

        test("It should leave the base untouched without paths, and skip the empty ones", () => {
            expect(joinUrl("https://example.com/")).toBe("https://example.com/")
            expect(joinUrl("https://example.com", "", "api", "")).toBe("https://example.com/api")
        })

        test("It should join onto a path instead of a full URL", () => {
            expect(joinUrl("/", "/assets", "file.png")).toBe("/assets/file.png")
            expect(joinUrl("/silex/", "/assets")).toBe("/silex/assets")
            expect(joinUrl("", "/assets")).toBe("/assets")
        })

        test("It should leave a query string untouched, slashes included", () => {
            expect(joinUrl("https://example.com/", "/login?redirect=/home/&next=https://x.com//y/")).toBe(
                "https://example.com/login?redirect=/home/&next=https://x.com//y/",
            )
        })

        test("It should append a query-only or hash-only part without a slash", () => {
            expect(joinUrl("https://example.com/api", "?page=2")).toBe("https://example.com/api?page=2")
            expect(joinUrl("https://example.com/api", "#top")).toBe("https://example.com/api#top")
        })

        test("It should move the base's query string after the joined path, merging the query strings", () => {
            expect(joinUrl("https://example.com/api?key=1", "users")).toBe("https://example.com/api/users?key=1")
            expect(joinUrl("https://example.com/api?key=1", "users?page=2")).toBe(
                "https://example.com/api/users?key=1&page=2",
            )
        })

        test("It should put the hash last, keeping the last one, and read a '?' after a '#' as part of the hash", () => {
            expect(joinUrl("https://example.com/#old", "docs?lang=en#section")).toBe(
                "https://example.com/docs?lang=en#section",
            )
            expect(joinUrl("https://example.com", "docs#a?b=1")).toBe("https://example.com/docs#a?b=1")
        })
    })

    describe("fetchWithTimeout", () => {
        afterEach(() => {
            vi.unstubAllGlobals()
        })

        test("It should return the response of a successful request", async () => {
            mockFetch('{"ok":true}', { status: 200 })

            const response = await fetchWithTimeout("https://example.com/api", { timeoutMs: 1000 })

            expect(response.status).toBe(200)
            expect(await response.json()).toEqual({ ok: true })
        })

        test("It should pass the options through to fetch, with a signal and without the timeout", async () => {
            const fetchMock = mockFetch(null, { status: 204 })
            const url = new URL("https://example.com/api")

            await fetchWithTimeout(url, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: "{}",
                timeoutMs: 1000,
            })

            expect(fetchMock).toHaveBeenCalledOnce()
            expect(fetchMock.mock.calls[0][0]).toBe(url)
            expect(fetchMock.mock.calls[0][1]).toMatchObject({
                method: "POST",
                headers: { "content-type": "application/json" },
                body: "{}",
            })
            expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal)
        })

        test("It should throw an HttpResponseError carrying the request, the status and the body", async () => {
            mockFetch('{"message":"Website already exists"}', {
                status: 409,
                statusText: "Conflict",
            })

            const error = await fetchWithTimeout("https://example.com/api/websites/abc", {
                method: "put",
                timeoutMs: 1000,
            }).catch((error: unknown) => error)

            expect(error).toBeInstanceOf(HttpResponseError)
            expect(error).toBeInstanceOf(Error)
            expect(error).toMatchObject({
                name: "HttpResponseError",
                message: "PUT https://example.com/api/websites/abc was answered with 409 Conflict",
                method: "PUT",
                url: "https://example.com/api/websites/abc",
                status: 409,
                statusText: "Conflict",
                body: '{"message":"Website already exists"}',
            })
        })

        test("It should leave the status text out of the message when the response has none", async () => {
            mockFetch("", { status: 500 })

            await expect(fetchWithTimeout("https://example.com", { timeoutMs: 1000 })).rejects.toThrow(
                "GET https://example.com was answered with 500",
            )
        })

        test("It should abort the request with a TimeoutError once the timeout elapses", async () => {
            mockHangingFetch()

            await expect(fetchWithTimeout("https://example.com", { timeoutMs: 10 })).rejects.toMatchObject({
                name: "TimeoutError",
            })
        })

        test("It should still abort the request through the caller's own signal", async () => {
            mockHangingFetch()
            const controller = new AbortController()

            const request = fetchWithTimeout("https://example.com", {
                signal: controller.signal,
                timeoutMs: 60_000,
            })
            controller.abort()

            await expect(request).rejects.toMatchObject({ name: "AbortError" })
        })

        test("It should time out even with a caller's signal that never aborts", async () => {
            mockHangingFetch()

            await expect(
                fetchWithTimeout("https://example.com", {
                    signal: new AbortController().signal,
                    timeoutMs: 10,
                }),
            ).rejects.toMatchObject({ name: "TimeoutError" })
        })
    })

    describe("HttpResponseError", () => {
        test("It should be constructible on its own, e.g. to mock a refused request", () => {
            const error = new HttpResponseError({
                method: "GET",
                url: "https://example.com",
                status: 404,
                statusText: "Not Found",
                body: null,
            })

            expect(error.message).toBe("GET https://example.com was answered with 404 Not Found")
            expect(error.body).toBeNull()
        })

        test("It should keep the query string and hash out of its message, but not out of its url", () => {
            const error = new HttpResponseError({
                method: "GET",
                url: "https://example.com/api?token=secret#section",
                status: 401,
                statusText: "Unauthorized",
                body: null,
            })

            expect(error.message).toBe("GET https://example.com/api was answered with 401 Unauthorized")
            expect(error.url).toBe("https://example.com/api?token=secret#section")
        })
    })
})
