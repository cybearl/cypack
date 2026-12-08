import { createHash, timingSafeEqual } from "node:crypto"

/**
 * Compares a received secret (e.g. a token from a request header) with the expected one in constant time.
 * Both are hashed with SHA-256 first, so neither the secret's length nor the position of a mismatch leaks.
 * @param received The received value, anything that isn't a string being rejected.
 * @param expected The expected secret, an empty or missing one rejecting every value (e.g. an unset variable).
 * @returns Whether the received value is the expected secret.
 */
export function safeCompare(received: unknown, expected: string | undefined): boolean {
    if (typeof received !== "string" || !expected) return false

    const receivedHash = createHash("sha256").update(received, "utf8").digest()
    const expectedHash = createHash("sha256").update(expected, "utf8").digest()

    return timingSafeEqual(receivedHash, expectedHash)
}

/**
 * Extracts the token of an "Authorization: Bearer <token>" header, the scheme being case-insensitive.
 * @param authorizationHeader The "Authorization" header (e.g. `req.headers.authorization` or `headers.get(...)`).
 * @returns The token, `undefined` when the header is missing, of another scheme, or holds no single token.
 */
export function extractBearerToken(authorizationHeader: string | null | undefined): string | undefined {
    return authorizationHeader?.match(/^Bearer[ \t]+(\S+)[ \t]*$/i)?.[1]
}
