import { useEffect, useState } from "react"
import type { WindowState } from "@/electron/shared"

/**
 * The part of the window controls `useWindowState` reads, as created by `createWindowControlsApi`
 * in a preload script and exposed to the renderer through the context bridge.
 */
export type WindowStateSource = {
    /**
     * Reads the state of the window.
     * @returns The state of the window, or `null` when the page isn't owned by a window.
     */
    getState: () => Promise<WindowState | null>

    /**
     * Subscribes to the state changes of the window.
     * @param callback The function called with each new state.
     * @returns A function that removes the subscription.
     */
    onStateChange: (callback: (state: WindowState) => void) => () => void
}

/**
 * Tracks the state of the Electron window owning the page (focus, maximized, ...), read on mount
 * then updated on each change the main process broadcasts.
 * @param source The window controls, a stable object (e.g. `window.api.windows`) since a new one subscribes again.
 * @returns The state of the window, `null` until read or when the page isn't owned by a window.
 */
export function useWindowState(source: WindowStateSource): WindowState | null {
    const [state, setState] = useState<WindowState | null>(null)

    useEffect(() => {
        let isSubscribed = true
        let hasChanged = false

        const unsubscribe = source.onStateChange(nextState => {
            hasChanged = true
            setState(nextState)
        })

        // A change broadcast before the read resolves is at least as recent as what it read
        source.getState().then(initialState => {
            if (isSubscribed && !hasChanged) setState(initialState)
        })

        return () => {
            isSubscribed = false
            unsubscribe()
        }
    }, [source])

    return state
}
