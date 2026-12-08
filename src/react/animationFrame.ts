import { useEffect } from "react"
import { useLatestRef } from "@/react/latestRef"

/**
 * Calls a function on every animation frame with the time elapsed since the previous one, from the second frame
 * on, until the component unmounts, a new callback doesn't restart the loop.
 * @param callback The function called on each frame with the elapsed time in milliseconds, the latest one passed.
 * @param isActive Whether the loop runs, resuming it skips the time spent paused (optional, defaults to true).
 */
export function useAnimationFrame(callback: (deltaTime: number) => void, isActive = true) {
    const callbackRef = useLatestRef(callback)

    useEffect(() => {
        if (!isActive) return

        let frameId = 0
        let previousTime: number | null = null

        /**
         * Requests the next frame, then calls the callback with the time elapsed since the previous frame.
         * @param time The time the frame started at, in milliseconds.
         */
        const onFrame = (time: number) => {
            frameId = requestAnimationFrame(onFrame)
            if (previousTime !== null) callbackRef.current(time - previousTime)

            previousTime = time
        }

        frameId = requestAnimationFrame(onFrame)

        return () => cancelAnimationFrame(frameId)
    }, [isActive, callbackRef])
}
