import { useCallback, useSyncExternalStore } from "react"

/**
 * The name of a responsive breakpoint, as used in the Tailwind variants (e.g. `md:`).
 */
export type Breakpoint = "sm" | "md" | "lg" | "xl" | "2xl" | "3xl" | "4xl"

/**
 * The minimum viewport width of each breakpoint in pixels, Tailwind's defaults plus the `3xl` (130rem)
 * and `4xl` (160rem) the Cybearl themes add, from the narrowest to the widest.
 */
export const BREAKPOINTS: Readonly<Record<Breakpoint, number>> = {
    sm: 640,
    md: 768,
    lg: 1024,
    xl: 1280,
    "2xl": 1536,
    "3xl": 2080,
    "4xl": 2560,
}

/**
 * The names of the breakpoints, from the narrowest to the widest.
 */
const BREAKPOINT_NAMES = Object.keys(BREAKPOINTS) as Breakpoint[]

/**
 * Converts a width in pixels to the rem Tailwind writes its media queries in, so that they follow the browser's
 * default font size the same way (16 pixels each by default).
 * @param width The width in pixels.
 * @returns The width in rem, with its unit.
 */
function toRem(width: number): string {
    return `${width / 16}rem`
}

/**
 * Builds the media query matching the viewports at least as wide as a breakpoint.
 * @param name The breakpoint.
 * @returns The media query.
 */
function getBreakpointQuery(name: Breakpoint): string {
    return `(width >= ${toRem(BREAKPOINTS[name])})`
}

/**
 * The media query matching the viewports narrower than the `md` breakpoint.
 */
const MOBILE_QUERY = `(width < ${toRem(BREAKPOINTS.md)})`

/**
 * Tracks whether a CSS media query matches, through its change events, it holds `initialValue` while rendering
 * on the server and hydrating, so that both agree, and reads the real value on any other client render.
 * @param query The media query (e.g. `"(prefers-reduced-motion: reduce)"`).
 * @param initialValue The value used while rendering on the server and hydrating (optional, defaults to false).
 * @returns Whether the media query matches.
 */
export function useMediaQuery(query: string, initialValue = false): boolean {
    /**
     * Subscribes to the change events of the media query, stable for as long as the query doesn't change.
     * @param onChange The function called when the media query starts or stops matching.
     * @returns The function removing the subscription.
     */
    const subscribe = useCallback(
        (onChange: () => void) => {
            const mediaQueryList = window.matchMedia(query)
            mediaQueryList.addEventListener("change", onChange)

            return () => mediaQueryList.removeEventListener("change", onChange)
        },
        [query],
    )

    return useSyncExternalStore(
        subscribe,
        () => window.matchMedia(query).matches,
        () => initialValue,
    )
}

/**
 * Tracks whether the viewport is narrower than the `md` breakpoint (768 pixels), false on the server.
 * @returns Whether the viewport is a mobile one.
 */
export function useIsMobile(): boolean {
    return useMediaQuery(MOBILE_QUERY)
}

/**
 * Subscribes to the change events of the media query of every breakpoint.
 * @param onChange The function called when the viewport crosses a breakpoint.
 * @returns The function removing the subscriptions.
 */
function subscribeToBreakpoints(onChange: () => void): () => void {
    const mediaQueryLists = BREAKPOINT_NAMES.map(name => window.matchMedia(getBreakpointQuery(name)))
    for (const mediaQueryList of mediaQueryLists) mediaQueryList.addEventListener("change", onChange)

    return () => {
        for (const mediaQueryList of mediaQueryLists) mediaQueryList.removeEventListener("change", onChange)
    }
}

/**
 * Reads the widest breakpoint the viewport reaches.
 * @returns The breakpoint, `null` below `sm`.
 */
function getCurrentBreakpoint(): Breakpoint | null {
    return BREAKPOINT_NAMES.findLast(name => window.matchMedia(getBreakpointQuery(name)).matches) ?? null
}

/**
 * Tracks the widest breakpoint the viewport reaches, the way Tailwind's variants apply, through the change events
 * of one media query per breakpoint, `null` while rendering on the server and hydrating.
 * @returns The current breakpoint, `null` below `sm` (640 pixels).
 */
export function useBreakpoint(): Breakpoint | null {
    return useSyncExternalStore(subscribeToBreakpoints, getCurrentBreakpoint, () => null)
}
