// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react"
import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, test, vi } from "vitest"
import { BREAKPOINTS, useBreakpoint, useIsMobile, useMediaQuery } from "@/react/mediaQuery"

/**
 * A listener of a fake media query list.
 */
type ChangeListener = () => void

/**
 * A media query list of the fake viewport.
 */
type FakeMediaQueryList = {
    /**
     * The media query.
     */
    media: string

    /**
     * Whether the media query matches.
     */
    matches: boolean

    /**
     * The change listeners.
     */
    listeners: Set<ChangeListener>

    /**
     * Adds a change listener.
     * @param type The event type.
     * @param listener The listener.
     */
    addEventListener: (type: "change", listener: ChangeListener) => void

    /**
     * Removes a change listener.
     * @param type The event type.
     * @param listener The listener.
     */
    removeEventListener: (type: "change", listener: ChangeListener) => void
}

/**
 * A fake viewport stubbing `window.matchMedia`.
 */
type FakeViewport = {
    /**
     * Resizes the viewport, notifying the lists whose result changes.
     * @param width The new width, in pixels.
     */
    resize: (width: number) => void

    /**
     * Sets whether a media query other than a width one matches, notifying its lists if that changes.
     * @param query The media query.
     * @param matches Whether it matches.
     */
    setFeature: (query: string, matches: boolean) => void

    /**
     * Counts the change listeners currently attached.
     * @returns The number of listeners.
     */
    countListeners: () => number

    /**
     * The stubbed `window.matchMedia`.
     */
    matchMedia: ReturnType<typeof vi.fn<(query: string) => FakeMediaQueryList>>
}

/**
 * Stubs `window.matchMedia` with a viewport of the given width, evaluating the width media queries
 * the way a browser does with rem of 16 pixels.
 * @param initialWidth The width of the viewport, in pixels.
 * @returns The fake viewport.
 */
function stubViewport(initialWidth: number): FakeViewport {
    let width = initialWidth
    const features = new Set<string>()
    const lists = new Set<FakeMediaQueryList>()

    /**
     * Evaluates a media query against the current viewport.
     * @param query The media query.
     * @returns Whether it matches.
     */
    const evaluate = (query: string) => {
        const match = /^\(width (>=|<) ([\d.]+)rem\)$/.exec(query)
        if (!match) return features.has(query)

        const threshold = Number(match[2]) * 16

        return match[1] === ">=" ? width >= threshold : width < threshold
    }

    /**
     * Updates every list, notifying those whose result changed.
     */
    const notify = () => {
        for (const list of lists) {
            const matches = evaluate(list.media)
            if (matches === list.matches) continue

            list.matches = matches
            for (const listener of [...list.listeners]) listener()
        }
    }

    const matchMedia = vi.fn((query: string) => {
        const list: FakeMediaQueryList = {
            media: query,
            matches: evaluate(query),
            listeners: new Set(),
            addEventListener: (_type, listener) => list.listeners.add(listener),
            removeEventListener: (_type, listener) => list.listeners.delete(listener),
        }

        lists.add(list)

        return list
    })

    vi.stubGlobal("matchMedia", matchMedia)

    return {
        resize: nextWidth => {
            width = nextWidth
            act(notify)
        },
        setFeature: (query, matches) => {
            if (matches) features.add(query)
            else features.delete(query)

            act(notify)
        },
        countListeners: () => [...lists].reduce((count, list) => count + list.listeners.size, 0),
        matchMedia,
    }
}

/**
 * Renders a hook on the server, as for server-side rendering, and reads what it returned.
 * @param useValue The hook to render.
 * @param viewport The fake viewport, telling how many media queries were read during that render.
 * @returns The value rendered on the server, and the number of media queries read during it.
 */
function renderOnServer<T>(useValue: () => T, viewport: FakeViewport) {
    const renders: { value: T; matchMediaCalls: number }[] = []

    /**
     * Records what the hook returns.
     * @returns Nothing to render.
     */
    function Probe() {
        renders.push({ value: useValue(), matchMediaCalls: viewport.matchMedia.mock.calls.length })

        return null
    }

    renderToString(createElement(Probe))

    return renders[0]
}

afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
})

describe("mediaQuery", () => {
    describe("BREAKPOINTS", () => {
        test("It should hold Tailwind's breakpoints plus the 3xl and 4xl of the Cybearl themes, from the narrowest", () => {
            expect(Object.entries(BREAKPOINTS)).toEqual([
                ["sm", 640],
                ["md", 768],
                ["lg", 1024],
                ["xl", 1280],
                ["2xl", 1536],
                ["3xl", 2080],
                ["4xl", 2560],
            ])
        })
    })

    describe("useMediaQuery", () => {
        test("It should render the initial value on the server, without reading the media query", () => {
            const viewport = stubViewport(1000)
            viewport.setFeature("(prefers-reduced-motion: reduce)", true)

            expect(renderOnServer(() => useMediaQuery("(prefers-reduced-motion: reduce)"), viewport)).toEqual({
                value: false,
                matchMediaCalls: 0,
            })
            expect(renderOnServer(() => useMediaQuery("(prefers-reduced-motion: reduce)", true), viewport)).toEqual({
                value: true,
                matchMediaCalls: 0,
            })
        })

        test("It should read the media query on the first client render, with no initial flash", () => {
            const viewport = stubViewport(1000)
            viewport.setFeature("(prefers-reduced-motion: reduce)", true)

            const values: boolean[] = []
            renderHook(() => {
                values.push(useMediaQuery("(prefers-reduced-motion: reduce)"))
            })

            expect(values[0]).toBe(true)
        })

        test("It should read whether the media query matches once mounted", () => {
            const viewport = stubViewport(1000)
            viewport.setFeature("(prefers-reduced-motion: reduce)", true)

            const hook = renderHook(() => useMediaQuery("(prefers-reduced-motion: reduce)"))

            expect(hook.result.current).toBe(true)
        })

        test("It should follow the changes of the media query", () => {
            const viewport = stubViewport(1000)
            const hook = renderHook(() => useMediaQuery("(prefers-color-scheme: dark)"))

            expect(hook.result.current).toBe(false)

            viewport.setFeature("(prefers-color-scheme: dark)", true)
            expect(hook.result.current).toBe(true)

            viewport.setFeature("(prefers-color-scheme: dark)", false)
            expect(hook.result.current).toBe(false)
        })

        test("It should switch to a new media query and stop listening to the previous one", () => {
            const viewport = stubViewport(1000)
            viewport.setFeature("(hover: hover)", true)

            const hook = renderHook((props: { query: string }) => useMediaQuery(props.query), {
                initialProps: { query: "(hover: none)" },
            })

            expect(hook.result.current).toBe(false)

            hook.rerender({ query: "(hover: hover)" })
            expect(hook.result.current).toBe(true)
            expect(viewport.countListeners()).toBe(1)
        })

        test("It should stop listening once unmounted", () => {
            const viewport = stubViewport(1000)
            const hook = renderHook(() => useMediaQuery("(hover: hover)"))

            expect(viewport.countListeners()).toBe(1)

            hook.unmount()
            expect(viewport.countListeners()).toBe(0)
        })
    })

    describe("useIsMobile", () => {
        test("It should be false on the server", () => {
            const viewport = stubViewport(375)

            expect(renderOnServer(useIsMobile, viewport)).toEqual({
                value: false,
                matchMediaCalls: 0,
            })
        })

        test("It should tell whether the viewport is narrower than the md breakpoint", () => {
            stubViewport(767)
            expect(renderHook(useIsMobile).result.current).toBe(true)

            stubViewport(768)
            expect(renderHook(useIsMobile).result.current).toBe(false)
        })

        test("It should follow the viewport resizes", () => {
            const viewport = stubViewport(1280)
            const hook = renderHook(useIsMobile)

            viewport.resize(500)
            expect(hook.result.current).toBe(true)

            viewport.resize(800)
            expect(hook.result.current).toBe(false)
        })
    })

    describe("useBreakpoint", () => {
        test("It should be null on the server", () => {
            const viewport = stubViewport(1920)

            expect(renderOnServer(useBreakpoint, viewport)).toEqual({
                value: null,
                matchMediaCalls: 0,
            })
        })

        test("It should find the widest breakpoint the viewport reaches", () => {
            const cases: [number, string | null][] = [
                [320, null],
                [639, null],
                [640, "sm"],
                [1023, "md"],
                [1024, "lg"],
                [1920, "2xl"],
                [2080, "3xl"],
                [3840, "4xl"],
            ]

            for (const [width, breakpoint] of cases) {
                stubViewport(width)
                expect(renderHook(useBreakpoint).result.current).toBe(breakpoint)
            }
        })

        test("It should follow the viewport resizes", () => {
            const viewport = stubViewport(1280)
            const hook = renderHook(useBreakpoint)

            expect(hook.result.current).toBe("xl")

            viewport.resize(700)
            expect(hook.result.current).toBe("sm")

            viewport.resize(400)
            expect(hook.result.current).toBe(null)

            viewport.resize(2600)
            expect(hook.result.current).toBe("4xl")
        })

        test("It should stop listening once unmounted", () => {
            const viewport = stubViewport(1280)
            const hook = renderHook(useBreakpoint)

            expect(viewport.countListeners()).toBe(Object.keys(BREAKPOINTS).length)

            hook.unmount()
            expect(viewport.countListeners()).toBe(0)
        })
    })
})
