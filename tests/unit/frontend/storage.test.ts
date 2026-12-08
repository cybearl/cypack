import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { getRecentItems, parseFiniteNumber, pushRecentItem, readStorage, writeStorage } from "@/frontend/storage"

/**
 * Creates an in-memory `Storage`, optionally failing every write the way a full storage does.
 * @param isFull Whether every write throws a quota error.
 * @returns The storage.
 */
function createMemoryStorage(isFull = false): Storage {
    const items = new Map<string, string>()

    return {
        get length() {
            return items.size
        },
        clear: () => items.clear(),
        getItem: key => items.get(key) ?? null,
        key: index => [...items.keys()][index] ?? null,
        removeItem: key => {
            items.delete(key)
        },
        setItem: (key, value) => {
            if (isFull) throw new DOMException("The quota has been exceeded.", "QuotaExceededError")
            items.set(key, String(value))
        },
    }
}

/**
 * Reads a recent color, normalized to lowercase.
 * @param stored The stored value.
 * @returns The color, `undefined` when it isn't a string.
 */
function parseColor(stored: unknown): string | undefined {
    return typeof stored === "string" ? stored.toLowerCase() : undefined
}

describe("storage", () => {
    let storage: Storage

    beforeEach(() => {
        storage = createMemoryStorage()
        vi.stubGlobal("window", { localStorage: storage })
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    describe("readStorage", () => {
        test("It should read and validate a JSON value", () => {
            storage.setItem("count", "1.5")
            expect(readStorage("count", parseFiniteNumber)).toBe(1.5)
        })

        test("It should return undefined for a missing key", () => {
            expect(readStorage("count", parseFiniteNumber)).toBeUndefined()
        })

        test("It should return undefined for a value that isn't valid JSON", () => {
            storage.setItem("count", "12abc")
            expect(readStorage("count", parseFiniteNumber)).toBeUndefined()
        })

        test("It should return undefined for a value rejected by the parser, or one that makes it throw", () => {
            storage.setItem("count", '"12"')
            expect(readStorage("count", parseFiniteNumber)).toBeUndefined()

            /**
             * Rejects every value by throwing, the way a schema's `parse` does.
             */
            const throwingParse = () => {
                throw new Error("Invalid value")
            }

            expect(readStorage("count", throwingParse)).toBeUndefined()
        })

        test("It should return undefined on the server, where there's no window", () => {
            vi.stubGlobal("window", undefined)
            expect(readStorage("count", parseFiniteNumber)).toBeUndefined()
        })

        test("It should return undefined when the browser blocks the storage", () => {
            const blockedWindow = {
                get localStorage(): Storage {
                    throw new DOMException("The operation is insecure.", "SecurityError")
                },
            }

            vi.stubGlobal("window", blockedWindow)
            expect(readStorage("count", parseFiniteNumber)).toBeUndefined()
        })
    })

    describe("writeStorage", () => {
        test("It should write a value as JSON", () => {
            expect(writeStorage("settings", { theme: "dark" })).toBe(true)
            expect(storage.getItem("settings")).toBe('{"theme":"dark"}')
        })

        test("It should remove the key when the value is undefined", () => {
            storage.setItem("settings", "{}")

            expect(writeStorage("settings", undefined)).toBe(true)
            expect(storage.getItem("settings")).toBeNull()
        })

        test("It should return false for a value JSON can't serialize", () => {
            expect(writeStorage("settings", { count: BigInt(1) })).toBe(false)
            expect(writeStorage("settings", () => undefined)).toBe(false)
            expect(storage.getItem("settings")).toBeNull()
        })

        test("It should return false when the storage is full", () => {
            vi.stubGlobal("window", { localStorage: createMemoryStorage(true) })
            expect(writeStorage("settings", { theme: "dark" })).toBe(false)
        })

        test("It should return false on the server, where there's no window", () => {
            vi.stubGlobal("window", undefined)
            expect(writeStorage("settings", { theme: "dark" })).toBe(false)
        })
    })

    describe("parseFiniteNumber", () => {
        test("It should accept finite numbers only", () => {
            expect(parseFiniteNumber(1.5)).toBe(1.5)
            expect(parseFiniteNumber(-3)).toBe(-3)
            expect(parseFiniteNumber("1.5")).toBeUndefined()
            expect(parseFiniteNumber(Number.NaN)).toBeUndefined()
            expect(parseFiniteNumber(Number.POSITIVE_INFINITY)).toBeUndefined()
            expect(parseFiniteNumber(null)).toBeUndefined()
        })
    })

    describe("getRecentItems", () => {
        test("It should return the valid items, dropping the others", () => {
            storage.setItem("colors", '["#FFF", 12, "#000", null]')
            expect(getRecentItems("colors", parseColor)).toEqual(["#fff", "#000"])
        })

        test("It should return an empty list when the stored value isn't a list", () => {
            storage.setItem("colors", '{"0":"#fff"}')
            expect(getRecentItems("colors", parseColor)).toEqual([])
        })

        test("It should return an empty list on the server, where there's no window", () => {
            vi.stubGlobal("window", undefined)
            expect(getRecentItems("colors", parseColor)).toEqual([])
        })
    })

    describe("pushRecentItem", () => {
        const options = {
            parse: parseColor,
            maxCount: 3,
        }

        test("It should put the item first and store the list", () => {
            pushRecentItem("colors", "#111", options)

            expect(pushRecentItem("colors", "#222", options)).toEqual(["#222", "#111"])
            expect(getRecentItems("colors", parseColor)).toEqual(["#222", "#111"])
        })

        test("It should move an item already in the list to the front", () => {
            pushRecentItem("colors", "#111", options)
            pushRecentItem("colors", "#222", options)

            expect(pushRecentItem("colors", "#111", options)).toEqual(["#111", "#222"])
        })

        test("It should compare the items once parsed, so normalized duplicates are merged", () => {
            pushRecentItem("colors", "#abc", options)
            pushRecentItem("colors", "#111", options)

            expect(pushRecentItem("colors", "#ABC", options)).toEqual(["#abc", "#111"])
        })

        test("It should drop the oldest items past the most kept", () => {
            for (const color of ["#111", "#222", "#333", "#444"]) pushRecentItem("colors", color, options)
            expect(getRecentItems("colors", parseColor)).toEqual(["#444", "#333", "#222"])
        })

        test("It should leave the list untouched when the parser rejects the item", () => {
            pushRecentItem("colors", "#111", options)

            expect(pushRecentItem("colors", 12, options)).toEqual(["#111"])
            expect(getRecentItems("colors", parseColor)).toEqual(["#111"])
        })

        test("It should still return the updated list when the storage is full", () => {
            vi.stubGlobal("window", { localStorage: createMemoryStorage(true) })
            expect(pushRecentItem("colors", "#111", options)).toEqual(["#111"])
        })

        test("It should not throw on the server, where there's no window", () => {
            vi.stubGlobal("window", undefined)
            expect(pushRecentItem("colors", "#111", options)).toEqual(["#111"])
        })
    })
})
