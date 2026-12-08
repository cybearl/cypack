// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import useGoBack from "@/next/client/useGoBack"

/**
 * The part of the Pages Router the hook uses.
 */
type MockRouter = {
    asPath: string
    back: ReturnType<typeof vi.fn>
    push: ReturnType<typeof vi.fn>
}

const mocks = vi.hoisted(() => ({ router: null as unknown as MockRouter }))

vi.mock("next/router.js", () => ({ useRouter: () => mocks.router }))

/**
 * Sets the number of entries in the session history.
 * @param length The number of entries.
 */
function mockHistoryLength(length: number) {
    vi.spyOn(window.history, "length", "get").mockReturnValue(length)
}

/**
 * Replaces the router by one on another path, as the Pages Router does after a navigation.
 * @param asPath The path navigated to.
 */
function navigate(asPath: string) {
    mocks.router = { ...mocks.router, asPath }
}

beforeEach(() => {
    vi.useFakeTimers()

    mocks.router = {
        asPath: "/current",
        back: vi.fn(),
        push: vi.fn(),
    }
})

afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
})

describe("useGoBack", () => {
    test("It should go back, without the fallback once the page is left", () => {
        mockHistoryLength(2)
        const { result, rerender } = renderHook(() => useGoBack())

        act(() => result.current.handleGoBack())
        expect(mocks.router.back).toHaveBeenCalledOnce()

        navigate("/previous")
        rerender()

        act(() => vi.advanceTimersByTime(512))
        expect(mocks.router.push).not.toHaveBeenCalled()
    })

    test("It should go to the fallback path when going back didn't leave the page", () => {
        mockHistoryLength(2)
        const { result } = renderHook(() => useGoBack())

        act(() => result.current.handleGoBack())
        act(() => vi.advanceTimersByTime(511))
        expect(mocks.router.push).not.toHaveBeenCalled()

        act(() => vi.advanceTimersByTime(1))
        expect(mocks.router.push).toHaveBeenCalledExactlyOnceWith("/")
    })

    test("It should go to the fallback path when there is no previous page", () => {
        mockHistoryLength(1)
        const { result } = renderHook(() => useGoBack())

        act(() => result.current.handleGoBack())
        expect(mocks.router.back).not.toHaveBeenCalled()
        expect(mocks.router.push).toHaveBeenCalledExactlyOnceWith("/")
    })

    test("It should ignore the calls made while one is pending", () => {
        mockHistoryLength(2)
        const { result, rerender } = renderHook(() => useGoBack())

        act(() => result.current.handleGoBack())
        act(() => result.current.handleGoBack())
        expect(mocks.router.back).toHaveBeenCalledOnce()

        navigate("/previous")
        rerender()
        act(() => vi.advanceTimersByTime(512))

        act(() => result.current.handleGoBack())
        expect(mocks.router.back).toHaveBeenCalledTimes(2)
    })

    test("It should use a custom fallback path and timeout", () => {
        mockHistoryLength(2)
        const { result } = renderHook(() => useGoBack({ fallbackPath: "/home", timeout: 1000 }))

        act(() => result.current.handleGoBack())
        act(() => vi.advanceTimersByTime(512))
        expect(mocks.router.push).not.toHaveBeenCalled()

        act(() => vi.advanceTimersByTime(488))
        expect(mocks.router.push).toHaveBeenCalledExactlyOnceWith("/home")
    })

    test("It should not go to the fallback path once unmounted", () => {
        mockHistoryLength(2)
        const { result, unmount } = renderHook(() => useGoBack())

        act(() => result.current.handleGoBack())
        unmount()

        vi.advanceTimersByTime(512)
        expect(mocks.router.push).not.toHaveBeenCalled()
    })
})
