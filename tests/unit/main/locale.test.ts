import { describe, expect, test } from "vitest"
import { createLocaleResolver } from "@/main/locale"

/**
 * Creates the resolver of an app supporting French (the default) and English.
 * @returns The locale resolver.
 */
function createResolver() {
    return createLocaleResolver({
        locales: ["fr", "en"],
        defaultLocale: "fr",
        cookieName: "app-locale",
    })
}

describe("locale", () => {
    describe("createLocaleResolver", () => {
        test("It should throw when the default locale isn't supported", () => {
            expect(() =>
                createLocaleResolver({
                    locales: ["fr", "en"],
                    // @ts-expect-error The default locale must be one of the supported locales
                    defaultLocale: "de",
                    cookieName: "app-locale",
                }),
            ).toThrow('"de"')
        })
    })

    describe("isLocale", () => {
        test("It should accept the supported locales only", () => {
            const resolver = createResolver()

            expect(resolver.isLocale("fr")).toBe(true)
            expect(resolver.isLocale("en")).toBe(true)
            expect(resolver.isLocale("de")).toBe(false)
            expect(resolver.isLocale("FR")).toBe(false)
            expect(resolver.isLocale(undefined)).toBe(false)
            expect(resolver.isLocale(1)).toBe(false)
        })
    })

    describe("getLocaleFromCookieHeader", () => {
        test("It should read a supported locale from the locale cookie", () => {
            const resolver = createResolver()

            expect(resolver.getLocaleFromCookieHeader("theme=dark; app-locale=en")).toBe("en")
            expect(resolver.getLocaleFromCookieHeader("app-locale=fr")).toBe("fr")
        })

        test("It should return null without a supported locale cookie", () => {
            const resolver = createResolver()

            expect(resolver.getLocaleFromCookieHeader("app-locale=de")).toBeNull()
            expect(resolver.getLocaleFromCookieHeader("other-locale=en")).toBeNull()
            expect(resolver.getLocaleFromCookieHeader("app-locale=%")).toBeNull()
            expect(resolver.getLocaleFromCookieHeader(undefined)).toBeNull()
        })
    })

    describe("getLocaleFromAcceptLanguage", () => {
        test("It should pick the supported locale with the highest quality", () => {
            const resolver = createResolver()

            expect(resolver.getLocaleFromAcceptLanguage("de;q=1, en;q=0.9, fr;q=0.8")).toBe("en")
            expect(resolver.getLocaleFromAcceptLanguage("fr;q=0.5, en;q=0.7")).toBe("en")
        })

        test("It should keep the header's order between equal qualities", () => {
            const resolver = createResolver()

            expect(resolver.getLocaleFromAcceptLanguage("en, fr")).toBe("en")
            expect(resolver.getLocaleFromAcceptLanguage("fr, en")).toBe("fr")
        })

        test("It should fall back from a regional tag to its language", () => {
            const resolver = createResolver()

            expect(resolver.getLocaleFromAcceptLanguage("fr-CA,fr;q=0.9,en;q=0.8")).toBe("fr")
            expect(resolver.getLocaleFromAcceptLanguage("de-DE, en-GB;q=0.9")).toBe("en")
        })

        test("It should match a regional locale exactly before its language, case-insensitively", () => {
            const resolver = createLocaleResolver({
                locales: ["pt-BR", "pt", "en"],
                defaultLocale: "en",
                cookieName: "app-locale",
            })

            expect(resolver.getLocaleFromAcceptLanguage("pt-br")).toBe("pt-BR")
            expect(resolver.getLocaleFromAcceptLanguage("pt-PT")).toBe("pt")
            expect(resolver.getLocaleFromAcceptLanguage("EN-us")).toBe("en")
        })

        test("It should skip the excluded and malformed languages", () => {
            const resolver = createResolver()

            expect(resolver.getLocaleFromAcceptLanguage("en;q=0, fr;q=0.1")).toBe("fr")
            expect(resolver.getLocaleFromAcceptLanguage("en;q=abc, fr;q=0.1")).toBe("fr")
            expect(resolver.getLocaleFromAcceptLanguage("en;q=0")).toBeNull()
        })

        test("It should return null when no language is supported", () => {
            const resolver = createResolver()

            expect(resolver.getLocaleFromAcceptLanguage("de, es;q=0.9, *;q=0.1")).toBeNull()
            expect(resolver.getLocaleFromAcceptLanguage("")).toBeNull()
            expect(resolver.getLocaleFromAcceptLanguage(undefined)).toBeNull()
        })
    })

    describe("resolve", () => {
        test("It should prefer the user's setting over everything else", () => {
            const resolver = createResolver()

            expect(
                resolver.resolve({
                    userLocale: "en",
                    cookieHeader: "app-locale=fr",
                    acceptLanguage: "fr",
                }),
            ).toBe("en")
        })

        test("It should prefer the cookie over the Accept-Language header", () => {
            const resolver = createResolver()

            expect(
                resolver.resolve({
                    userLocale: "de",
                    cookieHeader: "app-locale=en",
                    acceptLanguage: "fr",
                }),
            ).toBe("en")
        })

        test("It should use the Accept-Language header without a supported cookie", () => {
            const resolver = createResolver()

            expect(
                resolver.resolve({
                    userLocale: null,
                    cookieHeader: "app-locale=de",
                    acceptLanguage: "en-US,en;q=0.9",
                }),
            ).toBe("en")
        })

        test("It should fall back to the default locale", () => {
            const resolver = createResolver()

            expect(resolver.resolve({ acceptLanguage: "de" })).toBe("fr")
            expect(resolver.resolve({})).toBe("fr")
        })
    })
})
