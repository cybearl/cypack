import { unstable_serialize } from "swr"
import { afterEach, describe, expect, test, vi } from "vitest"
import { isFirstLoad, parseSwrFallback, preloadQuery, serializeSwrFallback } from "@/swr/fallback"

afterEach(() => {
    vi.restoreAllMocks()
})

describe("fallback", () => {
    describe("preloadQuery", () => {
        test("It should return the data of a successful query", async () => {
            await expect(preloadQuery("sites", async () => ["a", "b"])).resolves.toEqual(["a", "b"])
        })

        test("It should warn and return undefined when the query fails", async () => {
            const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)

            await expect(
                preloadQuery("sites", async () => {
                    throw new Error("Forbidden")
                }),
            ).resolves.toBeUndefined()

            expect(warn).toHaveBeenCalledOnce()
            expect(String(warn.mock.calls[0][0])).toContain('Failed to preload "sites": Forbidden')
        })

        test("It should report the error to the given callback instead of warning", async () => {
            const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
            const onError = vi.fn()
            const error = new Error("Forbidden")

            await expect(
                preloadQuery(
                    "sites",
                    async () => {
                        throw error
                    },
                    onError,
                ),
            ).resolves.toBeUndefined()

            expect(onError).toHaveBeenCalledExactlyOnceWith(error)
            expect(warn).not.toHaveBeenCalled()
        })

        test("It should catch a query throwing synchronously", async () => {
            const onError = vi.fn()

            await expect(
                preloadQuery(
                    "sites",
                    () => {
                        throw new Error("Sync")
                    },
                    onError,
                ),
            ).resolves.toBeUndefined()

            expect(onError).toHaveBeenCalledOnce()
        })
    })

    describe("serializeSwrFallback and parseSwrFallback", () => {
        test("It should key the data like SWR does and keep dates through the round trip", () => {
            const createdAt = new Date("2026-01-02T03:04:05.000Z")
            const sites = [{ id: 1, createdAt }]

            const fallback = parseSwrFallback(
                serializeSwrFallback([
                    [["sites"], sites],
                    ["/api/users", { count: 2 }],
                    [["sites", { page: 2 }], []],
                ]),
            )

            expect(fallback).toEqual({
                [unstable_serialize(["sites"])]: sites,
                "/api/users": { count: 2 },
                [unstable_serialize(["sites", { page: 2 }])]: [],
            })
            expect((fallback[unstable_serialize(["sites"])] as typeof sites)[0].createdAt).toBeInstanceOf(Date)
        })

        test("It should leave out the undefined data and the disabled keys", () => {
            const fallback = parseSwrFallback(
                serializeSwrFallback([
                    [["sites"], undefined],
                    [null, ["a"]],
                    [false, ["b"]],
                    [["users"], null],
                ]),
            )

            expect(fallback).toEqual({ [unstable_serialize(["users"])]: null })
        })

        test("It should serialize an empty fallback", () => {
            expect(parseSwrFallback(serializeSwrFallback([]))).toEqual({})
        })
    })

    describe("isFirstLoad", () => {
        test("It should only be true while loading with no data to show", () => {
            expect(isFirstLoad({ isLoading: true, data: undefined })).toBe(true)
            expect(isFirstLoad({ isLoading: true, data: [] })).toBe(false)
            expect(isFirstLoad({ isLoading: false, data: undefined })).toBe(false)
        })
    })
})
