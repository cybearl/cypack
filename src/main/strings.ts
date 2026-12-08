/**
 * Safely converts any error into a string for parsing/searching.
 * @param error The error to convert.
 * @returns The error as a string.
 */
export function convertErrorToString(error: unknown): string {
    if (typeof error === "string") return error

    let stringifiedError = ""
    try {
        stringifiedError = JSON.stringify(error)
    } catch (_) {
        // Ignore
    }

    if (stringifiedError === "" || stringifiedError === "{}") stringifiedError = `${error}`

    return stringifiedError
}

/**
 * Reduces any thrown value to a displayable message: an error's message (its name when empty), a string as is,
 * an object's `message` string property, otherwise its string or JSON form, never throwing.
 * @param error The thrown value, typically the binding of a `catch` clause.
 * @returns The message.
 */
export function convertErrorToMessage(error: unknown): string {
    if (typeof error === "string") return error
    if (error instanceof Error) return error.message || error.name

    // An error-like object (from another realm, deserialized, or an API's error body)
    if (
        typeof error === "object" &&
        error !== null &&
        "message" in error &&
        typeof error.message === "string" &&
        error.message !== ""
    ) {
        return error.message
    }

    try {
        const text = String(error)
        if (text !== "[object Object]") return text
    } catch {
        // A null-prototype object, or a throwing "toString"
    }

    try {
        return JSON.stringify(error) ?? "[object Object]"
    } catch {
        // A circular structure, a bigint, or a throwing "toJSON"
        return "[object Object]"
    }
}

/**
 * The HTML entity of each character escaped by `escapeHtml`.
 */
const HTML_ESCAPES: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
}

/**
 * Escapes the characters that are special in HTML (`& < > " '`), so that a text can be written as an element's
 * content or as an attribute's value, quoted with either quote.
 * @param value The text to escape.
 * @returns The escaped text.
 */
export function escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, character => HTML_ESCAPES[character])
}

/**
 * Decodes all components of an object as URI components (e.g., for decoding Next.js `req.query`).
 * @param obj The object to decode.
 * @returns The decoded object.
 */
export function decodeObjectURIComponents(
    obj: Partial<{ [key: string]: string | string[] }>,
): Partial<{ [key: string]: string | string[] }> {
    for (const key in obj) {
        try {
            obj[key] = decodeURIComponent(String(obj[key]))
        } catch (_) {
            // Ignore decoding errors
        }
    }

    return obj
}
