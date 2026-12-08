// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { useDebouncedValue } from "@/react/debouncedValue"

/**
 * The props of the rendered hook.
 */
type DebouncedValueProps<T> = {
    /**
     * The value to debounce.
     */
    value: T

    /**
     * The debounce delay, in milliseconds.
     */
    delay: number
}

/**
 * Renders `useDebouncedValue` with props that can be changed through `rerender`.
 * @param initialProps The props of the first render.
 * @returns The rendered hook.
 */
function renderDebouncedValue<T>(initialProps: DebouncedValueProps<T>) {
    return renderHook((props: DebouncedValueProps<T>) => useDebouncedValue(props.value, props.delay), {
        initialProps,
    })
}

/**
 * Advances the fake timers inside `act`, so that the state updates they trigger are rendered.
 * @param ms The number of milliseconds to advance by.
 */
function advance(ms: number) {
    act(() => {
        vi.advanceTimersByTime(ms)
    })
}

beforeEach(() => {
    vi.useFakeTimers()
})

afterEach(() => {
    cleanup()
    vi.useRealTimers()
})

describe("debouncedValue", () => {
    describe("useDebouncedValue", () => {
        test("It should start with the first value", () => {
            const hook = renderDebouncedValue({ value: "a", delay: 300 })

            expect(hook.result.current).toBe("a")
        })

        test("It should catch up once the value stopped changing for the delay", () => {
            const hook = renderDebouncedValue({ value: "a", delay: 300 })

            hook.rerender({ value: "ab", delay: 300 })
            advance(299)
            expect(hook.result.current).toBe("a")

            advance(1)
            expect(hook.result.current).toBe("ab")
        })

        test("It should skip the intermediate values when the value keeps changing", () => {
            const hook = renderDebouncedValue({ value: "a", delay: 300 })

            hook.rerender({ value: "ab", delay: 300 })
            advance(200)

            hook.rerender({ value: "abc", delay: 300 })
            advance(200)
            expect(hook.result.current).toBe("a")

            advance(100)
            expect(hook.result.current).toBe("abc")
        })

        test("It should store a function value as is instead of calling it", () => {
            const first = vi.fn(() => "first")
            const second = vi.fn(() => "second")
            const hook = renderDebouncedValue({ value: first, delay: 100 })

            expect(hook.result.current).toBe(first)

            hook.rerender({ value: second, delay: 100 })
            advance(100)

            expect(hook.result.current).toBe(second)
            expect(first).not.toHaveBeenCalled()
            expect(second).not.toHaveBeenCalled()
        })

        test("It should not update once unmounted", () => {
            const hook = renderDebouncedValue({ value: 1, delay: 100 })

            hook.rerender({ value: 2, delay: 100 })
            hook.unmount()

            expect(vi.getTimerCount()).toBe(0)
        })
    })
})
