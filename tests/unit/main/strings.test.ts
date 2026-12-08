import { describe, test } from "vitest"
import { convertErrorToMessage, convertErrorToString, decodeObjectURIComponents, escapeHtml } from "@/main/strings"

describe("strings", () => {
    describe("convertErrorToString", () => {
        test("It should return a string value as-is", ({ expect }) => {
            expect(convertErrorToString("plain error")).toBe("plain error")
        })

        test("It should convert an Error instance to its string representation", ({ expect }) => {
            expect(convertErrorToString(new Error("oops"))).toBe("Error: oops")
        })

        test("It should stringify a serializable object", ({ expect }) => {
            expect(convertErrorToString({ code: 42 })).toBe('{"code":42}')
        })

        test("It should fall back to the template literal if the object serializes to empty braces", ({ expect }) => {
            const err = new Error("fallback")
            const result = convertErrorToString(err)
            expect(result).toContain("fallback")
        })
    })

    describe("convertErrorToMessage", () => {
        test("It should return the message of an Error instance, without its name", ({ expect }) => {
            expect(convertErrorToMessage(new Error("oops"))).toBe("oops")
            expect(convertErrorToMessage(new TypeError("bad type"))).toBe("bad type")
        })

        test("It should fall back to the name of an Error instance with an empty message", ({ expect }) => {
            expect(convertErrorToMessage(new AggregateError([]))).toBe("AggregateError")
        })

        test("It should return a string value as-is", ({ expect }) => {
            expect(convertErrorToMessage("plain error")).toBe("plain error")
        })

        test("It should return the message property of an error-like object", ({ expect }) => {
            expect(convertErrorToMessage({ message: "Website already exists", code: 409 })).toBe(
                "Website already exists",
            )
        })

        test("It should stringify a plain object instead of returning [object Object]", ({ expect }) => {
            expect(convertErrorToMessage({ code: 42 })).toBe('{"code":42}')
            expect(convertErrorToMessage({ message: "" })).toBe('{"message":""}')
        })

        test("It should use the toString of an object defining one", ({ expect }) => {
            /**
             * A thrown value with its own string form.
             */
            class Failure {
                /**
                 * Describes the failure.
                 * @returns The description.
                 */
                toString() {
                    return "custom failure"
                }
            }

            expect(convertErrorToMessage(new Failure())).toBe("custom failure")
        })

        test("It should convert primitives with String", ({ expect }) => {
            expect(convertErrorToMessage(42)).toBe("42")
            expect(convertErrorToMessage(null)).toBe("null")
            expect(convertErrorToMessage(undefined)).toBe("undefined")
            expect(convertErrorToMessage(Symbol("failure"))).toBe("Symbol(failure)")
        })

        test("It should never throw, even for values String and JSON.stringify both choke on", ({ expect }) => {
            const circular: { self?: unknown } = {}
            circular.self = circular

            expect(convertErrorToMessage(circular)).toBe("[object Object]")
            expect(convertErrorToMessage(Object.create(null))).toBe("{}")
            expect(convertErrorToMessage({ value: 1n })).toBe("[object Object]")
        })
    })

    describe("escapeHtml", () => {
        test("It should escape each character that is special in HTML", ({ expect }) => {
            expect(escapeHtml(`<a href="x" title='y'>Tom & Jerry</a>`)).toBe(
                "&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;Tom &amp; Jerry&lt;/a&gt;",
            )
        })

        test("It should escape an ampersand starting an entity, so the text is shown as written", ({ expect }) => {
            expect(escapeHtml("&lt;")).toBe("&amp;lt;")
        })

        test("It should leave a text without special characters untouched", ({ expect }) => {
            expect(escapeHtml("Hello, world! (100%)")).toBe("Hello, world! (100%)")
            expect(escapeHtml("")).toBe("")
        })
    })

    describe("decodeObjectURIComponents", () => {
        test("It should decode URI-encoded string values", ({ expect }) => {
            expect(decodeObjectURIComponents({ key: "hello%20world" })).toStrictEqual({ key: "hello world" })
        })

        test("It should decode multiple keys", ({ expect }) => {
            expect(decodeObjectURIComponents({ a: "foo%20bar", b: "baz%21" })).toStrictEqual({
                a: "foo bar",
                b: "baz!",
            })
        })

        test("It should leave already-decoded values unchanged", ({ expect }) => {
            expect(decodeObjectURIComponents({ key: "plain" })).toStrictEqual({ key: "plain" })
        })

        test("It should return an empty object unchanged", ({ expect }) => {
            expect(decodeObjectURIComponents({})).toStrictEqual({})
        })
    })
})
