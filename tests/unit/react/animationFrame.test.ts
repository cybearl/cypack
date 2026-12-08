// @vitest-environment happy-dom
import { cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { useAnimationFrame } from "@/react/animationFrame"

/**
 * The props of the rendered hook.
 */
type AnimationFrameProps = {
    /**
     * The function called on each frame.
     */
    callback: (deltaTime: number) => void

    /**
     * Whether the loop runs.
     */
    isActive?: boolean
}

/**
 * Renders `useAnimationFrame` with props that can be changed through `rerender`.
 * @param initialProps The props of the first render.
 * @returns The rendered hook.
 */
function renderAnimationFrame(initialProps: AnimationFrameProps) {
    return renderHook((props: AnimationFrameProps) => useAnimationFrame(props.callback, props.isActive), {
        initialProps,
    })
}

/**
 * Runs the given number of animation frames on the fake timers, 16 milliseconds apart.
 * @param count The number of frames to run.
 */
function runFrames(count: number) {
    for (let i = 0; i < count; i++) vi.advanceTimersToNextFrame()
}

beforeEach(() => {
    vi.useFakeTimers()
})

afterEach(() => {
    cleanup()
    vi.useRealTimers()
})

describe("animationFrame", () => {
    describe("useAnimationFrame", () => {
        test("It should call the callback on each frame after the first with the time elapsed since the previous one", () => {
            const callback = vi.fn()
            renderAnimationFrame({ callback })

            runFrames(1)
            expect(callback).not.toHaveBeenCalled()

            runFrames(3)
            expect(callback).toHaveBeenCalledTimes(3)
            expect(callback).toHaveBeenNthCalledWith(1, 16)
            expect(callback).toHaveBeenNthCalledWith(3, 16)
        })

        test("It should call the latest callback without restarting the loop", () => {
            const firstCallback = vi.fn()
            const secondCallback = vi.fn()
            const hook = renderAnimationFrame({ callback: firstCallback })

            runFrames(2)
            hook.rerender({ callback: secondCallback })
            runFrames(1)

            expect(firstCallback).toHaveBeenCalledTimes(1)

            // A restarted loop would skip its first frame
            expect(secondCallback).toHaveBeenCalledExactlyOnceWith(16)
        })

        test("It should pause while inactive and skip the paused time once resumed", () => {
            const callback = vi.fn()
            const hook = renderAnimationFrame({ callback, isActive: false })

            runFrames(5)
            expect(callback).not.toHaveBeenCalled()

            hook.rerender({ callback, isActive: true })
            runFrames(2)
            expect(callback).toHaveBeenCalledExactlyOnceWith(16)

            hook.rerender({ callback, isActive: false })
            runFrames(10)
            hook.rerender({ callback, isActive: true })
            runFrames(2)

            expect(callback).toHaveBeenCalledTimes(2)
            expect(callback).toHaveBeenLastCalledWith(16)
        })

        test("It should keep running when the callback throws", () => {
            const callback = vi.fn(() => {
                throw new Error("Broken frame")
            })
            renderAnimationFrame({ callback })

            runFrames(1)
            expect(() => runFrames(1)).toThrow("Broken frame")
            expect(() => runFrames(1)).toThrow("Broken frame")
            expect(callback).toHaveBeenCalledTimes(2)
        })

        test("It should cancel the pending frame once unmounted", () => {
            const callback = vi.fn()
            const hook = renderAnimationFrame({ callback })

            runFrames(2)
            hook.unmount()
            runFrames(5)

            expect(callback).toHaveBeenCalledTimes(1)
            expect(vi.getTimerCount()).toBe(0)
        })
    })
})
