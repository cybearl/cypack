import { type IpcRendererEvent, ipcRenderer } from "electron"
import { resolveWindowControlsChannels, type WindowControlsOptions, type WindowState } from "@/electron/shared"

/**
 * The window controls a preload script exposes to its renderer.
 */
export type WindowControlsApi = {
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

    /**
     * Minimizes the window.
     */
    minimize: () => void

    /**
     * Maximizes the window, or restores it when it is maximized.
     */
    toggleMaximize: () => void

    /**
     * Closes the window.
     */
    close: () => void
}

/**
 * Creates the window controls of a preload script, talking to the handlers of `registerWindowControlsHandlers`
 * and to `attachWindowStateBroadcaster` in the main process.
 * @param options The options of the window controls, the same as in the main process (optional).
 * @returns The window controls.
 */
export function createWindowControlsApi(options?: WindowControlsOptions): WindowControlsApi {
    const channels = resolveWindowControlsChannels(options)

    return {
        getState: () => ipcRenderer.invoke(channels.getState),
        onStateChange: callback => {
            /**
             * Forwards a broadcast window state to the subscriber.
             * @param _event The IPC event, unused.
             * @param state The state of the window.
             */
            const listener = (_event: IpcRendererEvent, state: WindowState) => {
                callback(state)
            }

            ipcRenderer.on(channels.stateChanged, listener)
            return () => {
                ipcRenderer.off(channels.stateChanged, listener)
            }
        },
        minimize: () => ipcRenderer.send(channels.minimize),
        toggleMaximize: () => ipcRenderer.send(channels.toggleMaximize),
        close: () => ipcRenderer.send(channels.close),
    }
}
