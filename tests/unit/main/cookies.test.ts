import { describe, expect, test } from "vitest"
import { getCookieValue } from "@/main/cookies"

describe("cookies", () => {
    describe("getCookieValue", () => {
        test("It should read a cookie from a Cookie header", () => {
            expect(getCookieValue("theme=dark; locale=fr; session=abc", "locale")).toBe("fr")
        })

        test("It should read a cookie from a document.cookie string without spaces", () => {
            expect(getCookieValue("theme=dark;locale=en", "locale")).toBe("en")
        })

        test("It should keep the equal signs inside a value", () => {
            expect(getCookieValue("token=YWJj==; other=1", "token")).toBe("YWJj==")
        })

        test("It should decode a URI-encoded value", () => {
            expect(getCookieValue("name=Jos%C3%A9%20Doe", "name")).toBe("José Doe")
        })

        test("It should return a malformed URI-encoded value as it is instead of throwing", () => {
            expect(getCookieValue("bad=100%; good=1", "bad")).toBe("100%")
            expect(getCookieValue("bad=%E0%A4%A", "bad")).toBe("%E0%A4%A")
        })

        test("It should remove the double quotes wrapping a value", () => {
            expect(getCookieValue('quoted="a b"', "quoted")).toBe("a b")
        })

        test("It should return an empty string for a cookie set without a value", () => {
            expect(getCookieValue("empty=; other=1", "empty")).toBe("")
        })

        test("It should return the first cookie when a name is repeated", () => {
            expect(getCookieValue("locale=en; locale=fr", "locale")).toBe("en")
        })

        test("It should match the name exactly, not as a prefix or case-insensitively", () => {
            expect(getCookieValue("my-locale=en; Locale=de", "locale")).toBeNull()
        })

        test("It should skip the pairs without an equal sign", () => {
            expect(getCookieValue("locale; locale=fr", "locale")).toBe("fr")
        })

        test("It should return null when the cookie or the cookie string is missing", () => {
            expect(getCookieValue("theme=dark", "locale")).toBeNull()
            expect(getCookieValue("", "locale")).toBeNull()
            expect(getCookieValue(undefined, "locale")).toBeNull()
            expect(getCookieValue(null, "locale")).toBeNull()
        })
    })
})
