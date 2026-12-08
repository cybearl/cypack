import { describe, test } from "vitest"
import { formatJson, stringify } from "@/main/json"

describe("json", () => {
    describe("formatJson", () => {
        test("It should format a compact JSON string with 4-space indentation", ({ expect }) => {
            expect(formatJson('{"a":1}')).toBe('{\n    "a": 1\n}')
        })

        test("It should format a nested JSON string", ({ expect }) => {
            expect(formatJson('{"a":{"b":2}}')).toBe('{\n    "a": {\n        "b": 2\n    }\n}')
        })

        test("It should round-trip already-formatted JSON", ({ expect }) => {
            const input = '{"a":1,"b":2}'
            expect(formatJson(input)).toBe(formatJson(formatJson(input)))
        })
    })

    describe("stringify", () => {
        test("It should stringify a plain object with 4-space indentation", ({ expect }) => {
            expect(stringify({ a: 1 })).toBe('{\n    "a": 1\n}')
        })

        test("It should serialize BigInt values as strings", ({ expect }) => {
            expect(stringify({ n: BigInt(42) })).toBe('{\n    "n": "42"\n}')
        })

        test("It should serialize function values as their source string", ({ expect }) => {
            const result = stringify({ fn: () => 1 })
            expect(result).toContain('"fn"')
            expect(result).toContain("() => 1")
        })

        test("It should use the specified indentation level", ({ expect }) => {
            expect(stringify({ a: 1 }, 2)).toBe('{\n  "a": 1\n}')
        })

        test("It should leave errors as JSON.stringify does by default, keeping stack traces out", ({ expect }) => {
            expect(stringify({ error: new Error("boom") }, 0)).toBe('{"error":{}}')
        })

        test("It should serialize errors when asked to", ({ expect }) => {
            const error = Object.assign(new Error("boom", { cause: new RangeError("too far") }), { code: "E_BOOM" })
            const parsed = JSON.parse(stringify({ error }, 0, { serializeErrors: true }))

            expect(parsed.error.name).toBe("Error")
            expect(parsed.error.message).toBe("boom")
            expect(parsed.error.code).toBe("E_BOOM")
            expect(parsed.error.stack).toContain("Error: boom")
            expect(parsed.error.cause.name).toBe("RangeError")
            expect(parsed.error.cause.message).toBe("too far")
        })

        test("It should serialize the same error twice when it is not circular", ({ expect }) => {
            const error = new Error("shared")
            const parsed = JSON.parse(stringify({ a: error, b: error }, 0, { serializeErrors: true }))

            expect(parsed.a.message).toBe("shared")
            expect(parsed.b.message).toBe("shared")
        })

        test("It should throw on errors whose causes loop back, as on any circular structure", ({ expect }) => {
            const first = new Error("first")
            first.cause = new Error("second", { cause: first })

            expect(() => stringify(first, 0, { serializeErrors: true })).toThrow(TypeError)
        })
    })
})
