import { describe, expect, test } from "vitest"
import { extractBearerToken, safeCompare } from "@/backend/tokens"

describe("tokens", () => {
    describe("safeCompare", () => {
        test("It should accept the expected secret", () => {
            expect(safeCompare("s3cr3t-token", "s3cr3t-token")).toBe(true)
        })

        test("It should reject a different secret, of the same length or not", () => {
            expect(safeCompare("s3cr3t-tokem", "s3cr3t-token")).toBe(false)
            expect(safeCompare("s3cr3t", "s3cr3t-token")).toBe(false)
            expect(safeCompare("s3cr3t-token-and-more", "s3cr3t-token")).toBe(false)
            expect(safeCompare("", "s3cr3t-token")).toBe(false)
        })

        test("It should compare multibyte secrets without throwing", () => {
            expect(safeCompare("clé-日本語", "clé-日本語")).toBe(true)
            expect(safeCompare("cle-abc", "clé-日本語")).toBe(false)

            // Same string length, different byte length, which made a plain "timingSafeEqual" throw
            expect(safeCompare("é", "a")).toBe(false)
        })

        test("It should reject every value when the expected secret is empty or missing", () => {
            expect(safeCompare("", "")).toBe(false)
            expect(safeCompare("anything", "")).toBe(false)
            expect(safeCompare(undefined, undefined)).toBe(false)
            expect(safeCompare("anything", undefined)).toBe(false)
        })

        test("It should reject a received value that isn't a string", () => {
            expect(safeCompare(undefined, "s3cr3t-token")).toBe(false)
            expect(safeCompare(["s3cr3t-token"], "s3cr3t-token")).toBe(false)
            expect(safeCompare(12, "12")).toBe(false)
        })
    })

    describe("extractBearerToken", () => {
        test("It should extract the token of a bearer header", () => {
            expect(extractBearerToken("Bearer abc.DEF-123_~+/=")).toBe("abc.DEF-123_~+/=")
        })

        test("It should accept any case for the scheme and extra spaces around the token", () => {
            expect(extractBearerToken("bearer abc")).toBe("abc")
            expect(extractBearerToken("BEARER   abc  ")).toBe("abc")
        })

        test("It should return undefined for a missing header or another scheme", () => {
            expect(extractBearerToken(undefined)).toBeUndefined()
            expect(extractBearerToken(null)).toBeUndefined()
            expect(extractBearerToken("")).toBeUndefined()
            expect(extractBearerToken("Basic dXNlcjpwYXNz")).toBeUndefined()
            expect(extractBearerToken("Bearerabc")).toBeUndefined()
        })

        test("It should return undefined when there's no single token", () => {
            expect(extractBearerToken("Bearer")).toBeUndefined()
            expect(extractBearerToken("Bearer ")).toBeUndefined()
            expect(extractBearerToken("Bearer abc def")).toBeUndefined()
        })
    })
})
