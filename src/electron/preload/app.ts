import { ipcRenderer } from "electron"
import { type AppOptions, resolveAppChannels } from "@/electron/shared"

/**
 * The application information a preload script exposes to its renderer.
 */
export type AppApi = {
    /**
     * The version of the application.
     */
    version: string

    /**
     * Whether this renderer is the first one to load since the app started (a reload no longer is).
     */
    isFirstLoad: boolean
}

/**
 * Reads the application information from the handlers of `registerAppHandlers`, synchronously,
 * call it once per page as reading it consumes the first load.
 * @param options The options of the application information, the same as in the main process (optional).
 * @returns The application information.
 */
export function createAppApi(options?: AppOptions): AppApi {
    const channels = resolveAppChannels(options)

    return {
        version: String(ipcRenderer.sendSync(channels.getVersion)),
        isFirstLoad: ipcRenderer.sendSync(channels.consumeFirstLoad) === true,
    }
}
