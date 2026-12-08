import type { NextApiRequest, NextApiResponse } from "next"
import { afterEach, describe, expect, test, vi } from "vitest"
import type { CGASStatus } from "@/main/types/cgas"
import { createCGASStatusHandler } from "@/next/cgas"

/**
 * A minimal `NextApiResponse` mock, recording what the handler sends.
 */
type MockResponse = NextApiResponse & {
    statusCode: number
    headers: Record<string, string>
    body: unknown
}

/**
 * Creates a request with the given HTTP method and query.
 * @param method The HTTP method of the request.
 * @param query The query parameters of the request (optional).
 * @returns The mocked request.
 */
function createRequest(method: string, query: Record<string, string> = {}): NextApiRequest {
    return { method, query } as unknown as NextApiRequest
}

/**
 * Creates a response recording its status, headers and body.
 * @returns The mocked response.
 */
function createResponse(): MockResponse {
    const res = {
        statusCode: 200,
        headers: {},
        body: undefined,
        headersSent: false,
    } as unknown as MockResponse

    res.status = (status: number) => {
        res.statusCode = status
        return res
    }

    res.setHeader = (name: string, value: string) => {
        res.headers[name] = value
        return res
    }

    res.send = (body: unknown) => {
        res.body = body
        Object.assign(res, { headersSent: true })
    }

    return res
}

afterEach(() => {
    vi.useRealTimers()
})

describe("cgas", () => {
    describe("createCGASStatusHandler", () => {
        test("It should answer the status of the app on GET", async () => {
            vi.useFakeTimers({ now: new Date("2026-01-02T03:04:05.000Z") })

            const handler = createCGASStatusHandler({
                status: "in-maintenance",
                marker: "cgas-marker",
                version: "1.2.3",
                message: "A website provided by Cybearl, all rights reserved.",
            })

            const res = createResponse()
            await handler(createRequest("GET"), res)

            expect(res.statusCode).toBe(200)
            expect(res.body).toEqual({
                success: true,
                data: {
                    status: "in-maintenance",
                    marker: "cgas-marker",
                    timestamp: "2026-01-02T03:04:05.000Z",
                    version: {
                        raw: "1.2.3",
                        formatted: "v1.2.3",
                    },
                    message: "A website provided by Cybearl, all rights reserved.",
                } satisfies CGASStatus,
            })
        })

        test("It should fall back to the default message and an unavailable version", async () => {
            const res = createResponse()
            await createCGASStatusHandler({ status: "enabled", marker: "cgas-marker" })(createRequest("GET"), res)

            const status = (res.body as { data: CGASStatus }).data
            expect(status.message).toBe("The application is running smoothly.")
            expect(status.version).toEqual({ raw: "unavailable", formatted: "unavailable" })
        })

        test("It should answer the marker alone when markerOnly is true", async () => {
            const handler = createCGASStatusHandler({ status: "enabled", marker: "cgas-marker" })

            const markerOnlyRes = createResponse()
            await handler(createRequest("GET", { markerOnly: "true" }), markerOnlyRes)
            expect(markerOnlyRes.body).toEqual({ success: true, data: "cgas-marker" })

            const fullRes = createResponse()
            await handler(createRequest("GET", { markerOnly: "1" }), fullRes)
            expect((fullRes.body as { data: CGASStatus }).data.marker).toBe("cgas-marker")
        })

        test("It should answer 405 with an Allow header to any other method", async () => {
            const res = createResponse()
            await createCGASStatusHandler({ status: "enabled", marker: "cgas-marker" })(createRequest("POST"), res)

            expect(res.statusCode).toBe(405)
            expect(res.headers.Allow).toBe("GET")
        })
    })
})
