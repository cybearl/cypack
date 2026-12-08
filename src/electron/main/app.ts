import { app, ipcMain } from "electron"
import { type AppOptions, resolveAppChannels } from "@/electron/shared"

/**
 * Registers the synchronous IPC handlers answering with the version of the application, and whether
 * the calling renderer is the first one to load since they were registered (a reload no longer is).
 * @param options The options of the application information (optional).
 */
export function registerAppHandlers(options?: AppOptions) {
    const channels = resolveAppChannels(options)
    let isFirstLoadPending = true

    ipcMain.on(channels.getVersion, event => {
        event.returnValue = app.getVersion()
    })

    ipcMain.on(channels.consumeFirstLoad, event => {
        event.returnValue = isFirstLoadPending
        isFirstLoadPending = false
    })
}
