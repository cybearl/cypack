import { BrowserWindow, ipcMain } from "electron"
import { resolveWindowControlsChannels, type WindowControlsOptions, type WindowState } from "@/electron/shared"

/**
 * Reads the current state of a window.
 * @param window The window to read.
 * @returns A snapshot of its state.
 */
export function getWindowState(window: BrowserWindow): WindowState {
    return {
        isFocused: window.isFocused(),
        isVisible: window.isVisible(),
        isMinimized: window.isMinimized(),
        isMaximized: window.isMaximized(),
        isFullScreen: window.isFullScreen(),
    }
}

/**
 * Sends the state of a window to its renderer whenever it changes (focus, visibility, minimized,
 * maximized or full screen), on the `stateChanged` channel.
 * @param window The window to follow.
 * @param options The options of the window controls (optional).
 */
export function attachWindowStateBroadcaster(window: BrowserWindow, options?: WindowControlsOptions) {
    const channel = resolveWindowControlsChannels(options).stateChanged

    /**
     * Sends the current state of the window to its renderer, unless it is already destroyed.
     */
    const broadcast = () => {
        if (window.isDestroyed() || window.webContents.isDestroyed()) return
        window.webContents.send(channel, getWindowState(window))
    }

    // Focus
    window.on("focus", broadcast)
    window.on("blur", broadcast)

    // Visibility
    window.on("show", broadcast)
    window.on("hide", broadcast)
    window.on("minimize", broadcast)
    window.on("restore", broadcast)

    // Size
    window.on("maximize", broadcast)
    window.on("unmaximize", broadcast)
    window.on("enter-full-screen", broadcast)
    window.on("leave-full-screen", broadcast)
}

/**
 * Registers the IPC handlers letting a renderer read the state of its own window, and minimize,
 * maximize (or restore) and close it, such as from a custom title bar.
 * @param options The options of the window controls (optional).
 */
export function registerWindowControlsHandlers(options?: WindowControlsOptions) {
    const channels = resolveWindowControlsChannels(options)

    ipcMain.handle(channels.getState, event => {
        const window = BrowserWindow.fromWebContents(event.sender)
        return window ? getWindowState(window) : null
    })

    ipcMain.on(channels.minimize, event => {
        BrowserWindow.fromWebContents(event.sender)?.minimize()
    })

    ipcMain.on(channels.toggleMaximize, event => {
        const window = BrowserWindow.fromWebContents(event.sender)
        if (!window) return

        if (window.isMaximized()) window.unmaximize()
        else window.maximize()
    })

    ipcMain.on(channels.close, event => {
        BrowserWindow.fromWebContents(event.sender)?.close()
    })
}
