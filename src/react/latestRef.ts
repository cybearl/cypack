import { type RefObject, useLayoutEffect, useRef } from "react"

/**
 * Keeps the latest value of a hook argument in a ref, updated after each render before the effects run,
 * so a timer or a listener calls the latest callback without restarting when its identity changes.
 * @param value The value to keep.
 * @returns The ref holding the latest value.
 */
export function useLatestRef<T>(value: T): RefObject<T> {
    const ref = useRef(value)

    useLayoutEffect(() => {
        ref.current = value
    })

    return ref
}
