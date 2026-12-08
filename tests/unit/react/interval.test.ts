// @vitest-environment happy-dom
import { cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { useInterval } from "@/react/interval"

/**
 * The props of the rendered hook.
 */
type IntervalProps = {
    /**
     * The function called on each tick.
     */
    callback: () => void

    /**
     * The delay between two calls, `null` to pause.
     */
    delay: number | null
}

/**
 * Renders `useInterval` with props that can be changed through `rerender`.
 * @param initialProps The props of the first render.
 * @returns The rendered hook.
 */
function renderInterval(initialProps: IntervalProps) {
    return renderHook((props: IntervalProps) => useInterval(props.callback, props.delay), { initialProps })
}

beforeEach(() => {
    vi.useFakeTimers()
})

afterEach(() => {
    cleanup()
    vi.useRealTimers()
})

describe("interval", () => {
    describe("useInterval", () => {
        test("It should call the callback once per delay", () => {
            const callback = vi.fn()
            renderInterval({ callback, delay: 1000 })

            vi.advanceTimersByTime(999)
            expect(callback).not.toHaveBeenCalled()

            vi.advanceTimersByTime(1)
            expect(callback).toHaveBeenCalledTimes(1)

            vi.advanceTimersByTime(2000)
            expect(callback).toHaveBeenCalledTimes(3)
        })

        test("It should not call the callback while the delay is null, then start once it's set", () => {
            const callback = vi.fn()
            const hook = renderInterval({ callback, delay: null })

            vi.advanceTimersByTime(10_000)
            expect(callback).not.toHaveBeenCalled()

            hook.rerender({ callback, delay: 500 })
            vi.advanceTimersByTime(500)
            expect(callback).toHaveBeenCalledTimes(1)
        })

        test("It should pause when the delay becomes null", () => {
            const callback = vi.fn()
            const hook = renderInterval({ callback, delay: 100 })

            vi.advanceTimersByTime(100)
            hook.rerender({ callback, delay: null })
            vi.advanceTimersByTime(1000)

            expect(callback).toHaveBeenCalledTimes(1)
        })

        test("It should call the latest callback without restarting the countdown", () => {
            const firstCallback = vi.fn()
            const secondCallback = vi.fn()
            const hook = renderInterval({ callback: firstCallback, delay: 1000 })

            vi.advanceTimersByTime(600)
            hook.rerender({ callback: secondCallback, delay: 1000 })
            vi.advanceTimersByTime(400)

            expect(firstCallback).not.toHaveBeenCalled()
            expect(secondCallback).toHaveBeenCalledTimes(1)
        })

        test("It should restart the countdown when the delay changes", () => {
            const callback = vi.fn()
            const hook = renderInterval({ callback, delay: 1000 })

            vi.advanceTimersByTime(600)
            hook.rerender({ callback, delay: 500 })
            vi.advanceTimersByTime(400)
            expect(callback).not.toHaveBeenCalled()

            vi.advanceTimersByTime(100)
            expect(callback).toHaveBeenCalledTimes(1)
        })

        test("It should stop calling the callback once unmounted", () => {
            const callback = vi.fn()
            const hook = renderInterval({ callback, delay: 100 })

            hook.unmount()
            vi.advanceTimersByTime(1000)

            expect(callback).not.toHaveBeenCalled()
            expect(vi.getTimerCount()).toBe(0)
        })
    })
})
