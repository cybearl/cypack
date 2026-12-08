import { type RefObject, useEffect } from "react"
import { useLatestRef } from "@/react/latestRef"

/**
 * Calls a function when a pointer (mouse, touch or pen) is pressed outside an element, shadow DOM included,
 * a new callback doesn't re-attach the listener.
 * @param ref The ref of the element, nothing being called while it's unmounted.
 * @param callback The function called with the pointer event, the latest one passed being used.
 */
export function useOutsideClick(ref: RefObject<Element | null>, callback: (event: PointerEvent) => void) {
    const callbackRef = useLatestRef(callback)

    useEffect(() => {
        /**
         * Calls the callback when the pressed element is neither the referenced one nor one of its descendants.
         * @param event The pointer event.
         */
        const onPointerDown = (event: PointerEvent) => {
            if (ref.current && !event.composedPath().includes(ref.current)) callbackRef.current(event)
        }

        // Listened to while capturing, so that an element stopping the propagation can't hide the press
        document.addEventListener("pointerdown", onPointerDown, true)

        return () => document.removeEventListener("pointerdown", onPointerDown, true)
    }, [ref, callbackRef])
}
