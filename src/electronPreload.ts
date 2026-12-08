import { type AppApi, createAppApi } from "@/electron/preload/app"
import { type IpcError, safeInvoke } from "@/electron/preload/ipc"
import { createWindowControlsApi, type WindowControlsApi } from "@/electron/preload/windows"
import {
    APP_CHANNELS,
    type AppChannels,
    type AppOptions,
    type IpcErrorInfo,
    type IpcResult,
    WINDOW_CONTROLS_CHANNELS,
    type WindowControlsChannels,
    type WindowControlsOptions,
    type WindowState,
} from "@/electron/shared"

export type {
    // App
    AppApi,
    AppChannels,
    AppOptions,
    // IPC
    IpcError,
    IpcErrorInfo,
    IpcResult,
    // Window controls
    WindowControlsApi,
    WindowControlsChannels,
    WindowControlsOptions,
    WindowState,
}
export {
    // App
    APP_CHANNELS,
    createAppApi,
    // Window controls
    createWindowControlsApi,
    // IPC
    safeInvoke,
    WINDOW_CONTROLS_CHANNELS,
}
