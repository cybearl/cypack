// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import useTabs, { type UseTabsOptions } from "@/next/client/useTabs"

const mocks = vi.hoisted(() => ({ searchParams: new URLSearchParams() }))

vi.mock("next/navigation.js", () => ({ useSearchParams: () => mocks.searchParams }))

/**
 * The tabs of the tests.
 */
const TABS = {
    PROFILE: "profile",
    BILLING: "billing",
    SECURITY: "security",
} as const

/**
 * Sets the URL of the page, and the search parameters the router reads from it.
 * @param url The path of the page, with its query string and hash.
 * @param state The history state of the entry (optional).
 */
function setUrl(url: string, state: unknown = null) {
    window.history.replaceState(state, "", url)
    mocks.searchParams = new URLSearchParams(window.location.search)
}

/**
 * Renders the hook with the tabs of the tests, "profile" being the default tab.
 * @param options The options of the hook (optional).
 * @returns The rendered hook.
 */
function renderTabs(options?: UseTabsOptions) {
    return renderHook(() => useTabs(TABS, TABS.PROFILE, options))
}

/**
 * Gets the path, query string and hash of the page.
 * @returns The relative URL of the page.
 */
function getUrl(): string {
    return `${window.location.pathname}${window.location.search}${window.location.hash}`
}

beforeEach(() => {
    setUrl("/settings")
})

afterEach(() => {
    cleanup()
})

describe("useTabs", () => {
    test("It should start from the tab in the URL", () => {
        setUrl("/settings?tab=billing")
        const { result } = renderTabs()

        expect(result.current.currentTab).toBe("billing")
        expect(getUrl()).toBe("/settings?tab=billing")
    })

    test("It should write the default tab to the URL when it holds none or an unknown one", () => {
        setUrl("/settings?tab=unknown&page=2#top")
        const { result } = renderTabs()

        expect(result.current.currentTab).toBe("profile")
        expect(getUrl()).toBe("/settings?tab=profile&page=2#top")
    })

    test("It should switch tabs, writing them to the URL", () => {
        setUrl("/settings?page=2#top")
        const { result } = renderTabs()

        act(() => result.current.handleTabChange(TABS.SECURITY))

        expect(result.current.currentTab).toBe("security")
        expect(getUrl()).toBe("/settings?page=2&tab=security#top")
    })

    test("It should use a custom search parameter", () => {
        setUrl("/dashboard?dashboard-tab=billing")
        const { result } = renderTabs({ key: "dashboard-tab" })

        expect(result.current.currentTab).toBe("billing")

        act(() => result.current.handleTabChange(TABS.SECURITY))
        expect(getUrl()).toBe("/dashboard?dashboard-tab=security")
    })

    test("It should follow the URL when the router changes it", () => {
        const { result, rerender } = renderTabs()

        setUrl("/settings?tab=billing")
        rerender()

        expect(result.current.currentTab).toBe("billing")
    })

    test("It should switch tabs without touching the URL in state mode", () => {
        setUrl("/settings?tab=billing")
        const { result } = renderTabs({ mode: "state" })

        expect(result.current.currentTab).toBe("profile")

        act(() => result.current.handleTabChange(TABS.SECURITY))

        expect(result.current.currentTab).toBe("security")
        expect(getUrl()).toBe("/settings?tab=billing")
    })

    test("It should keep the history entry of the Pages Router", () => {
        const pagesRouterState = {
            __N: true,
            url: "/settings",
            as: "/settings",
            key: "abc",
        }

        setUrl("/settings", pagesRouterState)
        const { result } = renderTabs()

        act(() => result.current.handleTabChange(TABS.BILLING))

        expect(window.history.state).toEqual(pagesRouterState)
        expect(getUrl()).toBe("/settings?tab=billing")
    })

    test("It should give no state to the App Router, which keeps its own", () => {
        setUrl("/settings", { __NA: true })
        const { result } = renderTabs()

        act(() => result.current.handleTabChange(TABS.BILLING))

        expect(window.history.state).toBeNull()
    })
})
