import { useEffect } from "react"
import { useLatestRef } from "@/react/latestRef"

/**
 * Calls a function repeatedly, `delay` milliseconds apart, until the component unmounts, a new delay restarts
 * the countdown while a new callback doesn't.
 * @param callback The function called on each tick, the latest one passed being used.
 * @param delay The delay between two calls in milliseconds, `null` to pause.
 */
export function useInterval(callback: () => void, delay: number | null) {
    const callbackRef = useLatestRef(callback)

    useEffect(() => {
        if (delay === null) return

        const intervalId = setInterval(() => callbackRef.current(), delay)

        return () => clearInterval(intervalId)
    }, [delay, callbackRef])
}
