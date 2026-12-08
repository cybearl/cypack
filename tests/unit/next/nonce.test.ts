// @vitest-environment happy-dom
import { cleanup, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, test } from "vitest"
import { getNonce } from "@/main/nonce"
import { NonceProvider, type NonceProviderProps, useNonce } from "@/next/client/nonce"

/**
 * The nonce the wrapper passes to its `NonceProvider`, changed between renders.
 */
let providedNonce: string | undefined

/**
 * Renders its children under a `NonceProvider` giving `providedNonce` (called as a function,
 * its state then belongs to the wrapper, which re-renders along with the hook).
 * @param props The children.
 * @returns The provider element.
 */
function NonceWrapper(props: Pick<NonceProviderProps, "children">) {
    return NonceProvider({
        nonce: providedNonce,
        children: props.children,
    })
}

/**
 * Renders `useNonce` under a `NonceProvider`.
 * @param nonce The nonce to provide first.
 * @returns The rendered hook.
 */
function renderNonce(nonce: string | undefined) {
    providedNonce = nonce

    return renderHook(() => useNonce(), { wrapper: NonceWrapper })
}

afterEach(() => {
    cleanup()
})

describe("nonce", () => {
    describe("getNonce", () => {
        test("It should read the nonce from Node.js headers", () => {
            expect(getNonce({ "x-nonce": "abc" })).toBe("abc")
            expect(getNonce({ "x-nonce": ["abc", "def"] } as never)).toBe("abc")
        })

        test("It should read the nonce from Fetch API headers", () => {
            expect(getNonce(new Headers({ "X-Nonce": "abc" }))).toBe("abc")
        })

        test("It should return undefined without headers or without a nonce", () => {
            expect(getNonce(undefined)).toBeUndefined()
            expect(getNonce(null)).toBeUndefined()
            expect(getNonce({})).toBeUndefined()
            expect(getNonce(new Headers())).toBeUndefined()
        })
    })

    describe("useNonce", () => {
        test("It should return undefined outside a NonceProvider", () => {
            const { result } = renderHook(() => useNonce())

            expect(result.current).toBeUndefined()
        })

        test("It should return the nonce of the NonceProvider", () => {
            const { result } = renderNonce("abc")

            expect(result.current).toBe("abc")
        })

        test("It should return undefined when the page was served without a nonce", () => {
            const { result } = renderNonce(undefined)

            expect(result.current).toBeUndefined()
        })

        test("It should keep the last nonce once the provider receives none", () => {
            const { result, rerender } = renderNonce("abc")

            providedNonce = undefined
            rerender()
            expect(result.current).toBe("abc")

            providedNonce = "def"
            rerender()
            expect(result.current).toBe("def")

            providedNonce = undefined
            rerender()
            expect(result.current).toBe("def")
        })
    })
})
