// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, test, vi } from "vitest"
import type { WindowState } from "@/electron/shared"
import { useWindowState, type WindowStateSource } from "@/react/windowState"

/**
 * A fake window controls source, whose read resolves when the test says so.
 */
type FakeSource = WindowStateSource & {
    /**
     * Resolves the pending read.
     * @param state The state read.
     */
    resolveRead: (state: WindowState | null) => Promise<void>

    /**
     * Broadcasts a state change to the subscribers.
     * @param state The new state.
     */
    broadcast: (state: WindowState) => void

    /**
     * The current subscribers.
     */
    subscribers: Set<(state: WindowState) => void>
}

/**
 * Builds a window state, unfocused unless overridden.
 * @param overrides The fields to change.
 * @returns The window state.
 */
function createState(overrides: Partial<WindowState> = {}): WindowState {
    return {
        isFocused: false,
        isVisible: true,
        isMinimized: false,
        isMaximized: false,
        isFullScreen: false,
        ...overrides,
    }
}

/**
 * Creates a fake window controls source.
 * @returns The fake source.
 */
function createSource(): FakeSource {
    const subscribers = new Set<(state: WindowState) => void>()
    const reads = Promise.withResolvers<WindowState | null>()

    return {
        getState: vi.fn(() => reads.promise),
        onStateChange: vi.fn(callback => {
            subscribers.add(callback)

            return () => {
                subscribers.delete(callback)
            }
        }),
        resolveRead: async state => {
            await act(async () => {
                reads.resolve(state)
                await reads.promise
            })
        },
        broadcast: state => {
            act(() => {
                for (const subscriber of subscribers) subscriber(state)
            })
        },
        subscribers,
    }
}

afterEach(() => {
    cleanup()
})

describe("windowState", () => {
    describe("useWindowState", () => {
        test("It should be null until the state is read, then hold it", async () => {
            const source = createSource()
            const hook = renderHook(() => useWindowState(source))

            expect(hook.result.current).toBe(null)

            await source.resolveRead(createState({ isFocused: true }))
            expect(hook.result.current?.isFocused).toBe(true)
        })

        test("It should follow the broadcast state changes", async () => {
            const source = createSource()
            const hook = renderHook(() => useWindowState(source))
            await source.resolveRead(createState({ isFocused: true }))

            source.broadcast(createState({ isMaximized: true }))

            expect(hook.result.current).toEqual(createState({ isMaximized: true }))
        })

        test("It should keep a change broadcast before the read resolves over what it read", async () => {
            const source = createSource()
            const hook = renderHook(() => useWindowState(source))

            source.broadcast(createState({ isFocused: false }))
            await source.resolveRead(createState({ isFocused: true }))

            expect(hook.result.current?.isFocused).toBe(false)
        })

        test("It should stay null when the page isn't owned by a window", async () => {
            const source = createSource()
            const hook = renderHook(() => useWindowState(source))

            await source.resolveRead(null)

            expect(hook.result.current).toBe(null)
        })

        test("It should unsubscribe once unmounted", async () => {
            const source = createSource()
            const hook = renderHook(() => useWindowState(source))

            hook.unmount()
            expect(source.subscribers.size).toBe(0)

            await expect(source.resolveRead(createState())).resolves.toBeUndefined()
        })

        test("It should subscribe again to a new source", async () => {
            const firstSource = createSource()
            const secondSource = createSource()
            const hook = renderHook((props: { source: WindowStateSource }) => useWindowState(props.source), {
                initialProps: { source: firstSource },
            })

            hook.rerender({ source: secondSource })
            expect(firstSource.subscribers.size).toBe(0)
            expect(secondSource.subscribers.size).toBe(1)

            await secondSource.resolveRead(createState({ isFullScreen: true }))
            expect(hook.result.current?.isFullScreen).toBe(true)
        })

        test("It should subscribe once for a stable source, whatever the number of renders", () => {
            const source = createSource()
            const hook = renderHook(() => useWindowState(source))

            hook.rerender()
            hook.rerender()

            expect(source.getState).toHaveBeenCalledTimes(1)
            expect(source.onStateChange).toHaveBeenCalledTimes(1)
        })
    })
})
