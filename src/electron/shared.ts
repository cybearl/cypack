/**
 * What the renderer is told about an error thrown by a `safeHandle` handler, its stack trace stays
 * in the main process.
 */
export type IpcErrorInfo = {
    /**
     * The name of the error (e.g. `"TypeError"`), `"Error"` when the thrown value wasn't an `Error`.
     */
    name: string

    /**
     * The message of the error, or the thrown value converted to a string.
     */
    message: string

    /**
     * The code of the error when it carries a string or numeric one (e.g. `"ENOENT"`).
     */
    code?: string | number
}

/**
 * The envelope a `safeHandle` handler answers with, so the invocation never rejects and
 * `safeInvoke` can rebuild the error on the other side.
 */
export type IpcResult<T> =
    | {
          ok: true
          value: T
      }
    | {
          ok: false
          error: IpcErrorInfo
      }

/**
 * A snapshot of the state of a window, as broadcast to its renderer.
 */
export type WindowState = {
    /**
     * Whether the window has the focus.
     */
    isFocused: boolean

    /**
     * Whether the window is shown.
     */
    isVisible: boolean

    /**
     * Whether the window is minimized.
     */
    isMinimized: boolean

    /**
     * Whether the window is maximized.
     */
    isMaximized: boolean

    /**
     * Whether the window is in full screen mode.
     */
    isFullScreen: boolean
}

/**
 * The IPC channels the window controls go through.
 */
export type WindowControlsChannels = {
    /**
     * The channel invoked to read the state of the calling window.
     */
    getState: string

    /**
     * The channel the state of a window is broadcast on whenever it changes.
     */
    stateChanged: string

    /**
     * The channel minimizing the calling window.
     */
    minimize: string

    /**
     * The channel maximizing the calling window, or restoring it when it is maximized.
     */
    toggleMaximize: string

    /**
     * The channel closing the calling window.
     */
    close: string
}

/**
 * The options shared by both sides of the window controls, pass the same ones to each of them.
 */
export type WindowControlsOptions = {
    /**
     * The channels to use instead of the defaults (optional, defaults to `WINDOW_CONTROLS_CHANNELS`).
     */
    channels?: Partial<WindowControlsChannels>
}

/**
 * The synchronous IPC channels the application information is read through.
 */
export type AppChannels = {
    /**
     * The channel answering with the version of the application.
     */
    getVersion: string

    /**
     * The channel answering whether the calling renderer is the first one to load since the app started.
     */
    consumeFirstLoad: string
}

/**
 * The options shared by both sides of the application information, pass the same ones to each of them.
 */
export type AppOptions = {
    /**
     * The channels to use instead of the defaults (optional, defaults to `APP_CHANNELS`).
     */
    channels?: Partial<AppChannels>
}

/**
 * The default IPC channels of the window controls.
 */
export const WINDOW_CONTROLS_CHANNELS: Readonly<WindowControlsChannels> = {
    getState: "windows:get-state",
    stateChanged: "windows:state-changed",
    minimize: "windows:minimize",
    toggleMaximize: "windows:maximize-toggle",
    close: "windows:close",
}

/**
 * The default IPC channels of the application information.
 */
export const APP_CHANNELS: Readonly<AppChannels> = {
    getVersion: "app:get-version",
    consumeFirstLoad: "app:consume-first-load",
}

/**
 * Merges the window controls channels given in the options over the defaults.
 * @param options The options of the window controls (optional).
 * @returns The channels to use.
 */
export function resolveWindowControlsChannels(options?: WindowControlsOptions): WindowControlsChannels {
    return {
        ...WINDOW_CONTROLS_CHANNELS,
        ...options?.channels,
    }
}

/**
 * Merges the application information channels given in the options over the defaults.
 * @param options The options of the application information (optional).
 * @returns The channels to use.
 */
export function resolveAppChannels(options?: AppOptions): AppChannels {
    return {
        ...APP_CHANNELS,
        ...options?.channels,
    }
}
