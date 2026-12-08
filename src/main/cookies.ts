/**
 * Decodes a URI-encoded cookie value, a malformed one (e.g. a lone "%") being returned as it is.
 * @param value The raw cookie value.
 * @returns The decoded value.
 */
function decodeCookieValue(value: string): string {
    if (!value.includes("%")) return value

    try {
        return decodeURIComponent(value)
    } catch (_error) {
        return value
    }
}

/**
 * Reads a cookie from a cookie string, "document.cookie" or a request's "Cookie" header alike,
 * the value being URI-decoded and unquoted, the first cookie of that name winning.
 * @param cookieString The cookie string, "name=value" pairs separated by semicolons.
 * @param name The name of the cookie, case-sensitive.
 * @returns The value of the cookie, `null` when it isn't set.
 */
export function getCookieValue(cookieString: string | null | undefined, name: string): string | null {
    if (!cookieString) return null

    for (const pair of cookieString.split(";")) {
        // Split on the first "=" only, a value can hold more of them (e.g. base64 padding)
        const separatorIndex = pair.indexOf("=")
        if (separatorIndex === -1 || pair.slice(0, separatorIndex).trim() !== name) continue

        let value = pair.slice(separatorIndex + 1).trim()
        if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1)

        return decodeCookieValue(value)
    }

    return null
}
