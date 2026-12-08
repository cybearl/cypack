import { useSearchParams } from "next/navigation.js"
import { useCallback, useEffect, useMemo, useState } from "react"

/**
 * The options of `useTabs`.
 */
export type UseTabsOptions = {
    /**
     * Where the current tab is kept: "url" keeps it in a search parameter of the URL, so that it survives
     * a reload and can be linked to, "state" keeps it in the component only (optional, defaults to "url").
     */
    mode?: "url" | "state"

    /**
     * The name of the search parameter holding the current tab in "url" mode (optional, defaults to "tab").
     */
    key?: string
}

/**
 * The result of `useTabs`.
 */
export type UseTabsResult<Tab extends string> = {
    /**
     * The current tab, to pass as the `value` of a controlled tabs component.
     */
    currentTab: Tab

    /**
     * Switches to a tab, writing it to the URL in "url" mode, to pass as the `onValueChange`
     * of a controlled tabs component.
     */
    handleTabChange: (tab: Tab) => void
}

/**
 * Writes a tab to a search parameter of the URL without a navigation, keeping the history entry
 * of the Pages Router, which ignores a Back navigation to an entry it doesn't own.
 * @param key The name of the search parameter.
 * @param tab The tab to write.
 */
function writeTabToUrl(key: string, tab: string) {
    const params = new URLSearchParams(window.location.search)
    if (params.get(key) === tab) return

    params.set(key, tab)

    // The App Router keeps its own state and syncs "useSearchParams" when given none ("__NA" entries),
    // whereas the Pages Router needs its entry ("__N") to be kept as it is
    const state = window.history.state as { __N?: boolean } | null
    const url = `${window.location.pathname}?${params.toString()}${window.location.hash}`
    window.history.replaceState(state?.__N ? state : null, "", url)
}

/**
 * Manages controlled tabs, kept in a search parameter of the URL or in the component, a tab in the URL
 * that isn't one of the tabs being replaced by the default tab.
 * @param tabs The tabs, as an object or a string enum (e.g. `{ PROFILE: "profile", BILLING: "billing" }`).
 * @param defaultTab The tab shown when the URL holds none, or in "state" mode.
 * @param options The mode and the name of the search parameter.
 * @returns An object holding the current tab and the callback switching tabs.
 */
export default function useTabs<T extends Record<string, string>>(
    tabs: T,
    defaultTab: T[keyof T],
    options?: UseTabsOptions,
): UseTabsResult<T[keyof T]> {
    const searchParams = useSearchParams()

    const mode = options?.mode ?? "url"
    const key = options?.key ?? "tab"

    /**
     * Reads the tab from the URL in "url" mode, falling back to the default tab.
     * @returns The tab to start from.
     */
    const initialTab = useMemo(() => {
        if (mode === "state") return defaultTab

        const tabParam = searchParams.get(key)
        if (tabParam !== null && Object.values(tabs).includes(tabParam)) return tabParam as T[keyof T]

        return defaultTab
    }, [searchParams, tabs, defaultTab, mode, key])

    const [currentTab, setCurrentTab] = useState(initialTab)

    /**
     * Switches to a tab, writing it to the URL in "url" mode.
     * @param tab The tab to switch to.
     */
    const handleTabChange = useCallback(
        (tab: T[keyof T]) => {
            if (mode === "url") writeTabToUrl(key, tab)
            setCurrentTab(tab)
        },
        [mode, key],
    )

    // Follows the URL when it changes, and writes the tab to it on mount so that it can be linked to
    useEffect(() => handleTabChange(initialTab), [initialTab, handleTabChange])

    return {
        currentTab,
        handleTabChange,
    }
}
