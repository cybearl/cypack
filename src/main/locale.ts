import { getCookieValue } from "@/main/cookies"

/**
 * The options of `createLocaleResolver`.
 */
export type LocaleResolverOptions<L extends string> = {
    /**
     * The supported locales (e.g. `["fr", "en"]`).
     */
    locales: readonly L[]

    /**
     * The locale used when nothing (user setting, cookie, browser) tells otherwise, one of `locales`.
     */
    defaultLocale: NoInfer<L>

    /**
     * The name of the cookie keeping the last chosen locale.
     */
    cookieName: string
}

/**
 * What a request tells about its locale, from the strongest preference to the weakest.
 */
export type LocaleResolveInput = {
    /**
     * The locale saved in the user's settings, if signed in (optional).
     */
    userLocale?: string | null

    /**
     * The "Cookie" header of the request, or "document.cookie" (optional).
     */
    cookieHeader?: string | null

    /**
     * The "Accept-Language" header of the request (optional).
     */
    acceptLanguage?: string | null
}

/**
 * The locale helpers returned by `createLocaleResolver`, bound to its supported locales.
 */
export type LocaleResolver<L extends string> = {
    /**
     * Checks whether a value is one of the supported locales.
     */
    isLocale: (value: unknown) => value is L

    /**
     * Reads the locale saved in the locale cookie, from a "Cookie" header or "document.cookie",
     * `null` when there is none or it isn't supported.
     */
    getLocaleFromCookieHeader: (cookieHeader: string | null | undefined) => L | null

    /**
     * Picks the preferred supported locale from an "Accept-Language" header, by quality, a regional tag
     * falling back to its language (e.g. "fr-CA" to "fr"), `null` when none is supported.
     */
    getLocaleFromAcceptLanguage: (acceptLanguage: string | null | undefined) => L | null

    /**
     * Resolves the locale of a request: the user's setting, then the locale cookie,
     * then the browser's languages, then the default locale.
     */
    resolve: (input: LocaleResolveInput) => L
}

/**
 * A language range of an "Accept-Language" header along with its quality.
 */
type WeightedLanguage = {
    /**
     * The lowercased language tag (e.g. "fr-ca").
     */
    tag: string

    /**
     * The quality of the tag, from 0 (excluded) to 1.
     */
    quality: number
}

/**
 * Parses an "Accept-Language" header (e.g. "fr-CA,fr;q=0.9,en;q=0.8") into its language ranges,
 * by descending quality, the header's order breaking ties, without the excluded ones (q=0 or invalid).
 * @param acceptLanguage The "Accept-Language" header.
 * @returns The language ranges, the preferred one first.
 */
function parseAcceptLanguage(acceptLanguage: string): WeightedLanguage[] {
    const languages: WeightedLanguage[] = []

    for (const part of acceptLanguage.split(",")) {
        const [tag, ...params] = part.split(";")
        const qualityParam = params.map(param => param.trim()).find(param => /^q=/i.test(param))
        const quality = qualityParam === undefined ? 1 : Number(qualityParam.slice(2))

        if (tag.trim() !== "" && quality > 0) {
            languages.push({
                tag: tag.trim().toLowerCase(),
                quality,
            })
        }
    }

    // The sort is stable, so equally weighted languages keep the header's order
    return languages.sort((left, right) => right.quality - left.quality)
}

/**
 * Creates the locale helpers of an app from its supported locales: a type guard, the cookie and
 * "Accept-Language" lookups, and the resolution of a request's locale.
 * @param options The supported locales, the default one and the name of the locale cookie.
 * @returns The locale helpers.
 */
export function createLocaleResolver<const L extends string>(options: LocaleResolverOptions<L>): LocaleResolver<L> {
    const supportedLocales = new Set<string>(options.locales)
    const localesByLowercasedTag = new Map(options.locales.map(locale => [locale.toLowerCase(), locale]))

    if (!supportedLocales.has(options.defaultLocale)) {
        throw new Error(`The default locale "${options.defaultLocale}" isn't one of the supported locales.`)
    }

    /**
     * Checks whether a value is one of the supported locales.
     * @param value The value to check.
     * @returns Whether the value is a supported locale.
     */
    function isLocale(value: unknown): value is L {
        return typeof value === "string" && supportedLocales.has(value)
    }

    /**
     * Reads the locale saved in the locale cookie.
     * @param cookieHeader The "Cookie" header of the request, or "document.cookie".
     * @returns The saved locale, `null` when there is none or it isn't supported.
     */
    function getLocaleFromCookieHeader(cookieHeader: string | null | undefined): L | null {
        const value = getCookieValue(cookieHeader, options.cookieName)
        return isLocale(value) ? value : null
    }

    /**
     * Picks the preferred supported locale from an "Accept-Language" header.
     * @param acceptLanguage The "Accept-Language" header of the request.
     * @returns The preferred supported locale, `null` when none of them is accepted.
     */
    function getLocaleFromAcceptLanguage(acceptLanguage: string | null | undefined): L | null {
        if (!acceptLanguage) return null

        for (const language of parseAcceptLanguage(acceptLanguage)) {
            const locale =
                localesByLowercasedTag.get(language.tag) ?? localesByLowercasedTag.get(language.tag.split("-")[0])
            if (locale !== undefined) return locale
        }

        return null
    }

    /**
     * Resolves the locale of a request.
     * @param input The user's setting, the "Cookie" header and the "Accept-Language" header, each optional.
     * @returns The resolved locale.
     */
    function resolve(input: LocaleResolveInput): L {
        if (isLocale(input.userLocale)) return input.userLocale

        return (
            getLocaleFromCookieHeader(input.cookieHeader) ??
            getLocaleFromAcceptLanguage(input.acceptLanguage) ??
            options.defaultLocale
        )
    }

    return {
        isLocale,
        getLocaleFromCookieHeader,
        getLocaleFromAcceptLanguage,
        resolve,
    }
}
