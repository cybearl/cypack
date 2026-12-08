import { registerAppHandlers } from "@/electron/main/app"
import { bindStoreToChannel, broadcastToAllWindows, type Subscribable } from "@/electron/main/broadcast"
import { type SafeHandleOptions, safeHandle } from "@/electron/main/ipc"
import {
    type LoadRendererRouteOptions,
    loadRendererRoute,
    type OpenExternalLinksOptions,
    openExternalLinksInBrowser,
} from "@/electron/main/navigation"
import {
    attachWindowPlacementPersistence,
    restoreWindowPlacement,
    type WindowBounds,
    type WindowPlacement,
    type WindowPlacementOptions,
    type WindowPlacementStore,
} from "@/electron/main/placement"
import { attachWindowStateBroadcaster, getWindowState, registerWindowControlsHandlers } from "@/electron/main/windows"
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
    AppChannels,
    AppOptions,
    // IPC
    IpcErrorInfo,
    IpcResult,
    // Navigation
    LoadRendererRouteOptions,
    OpenExternalLinksOptions,
    SafeHandleOptions,
    // Broadcast
    Subscribable,
    // Window placement
    WindowBounds,
    // Window controls
    WindowControlsChannels,
    WindowControlsOptions,
    WindowPlacement,
    WindowPlacementOptions,
    WindowPlacementStore,
    WindowState,
}
export {
    // App
    APP_CHANNELS,
    // Window placement
    attachWindowPlacementPersistence,
    // Window controls
    attachWindowStateBroadcaster,
    // Broadcast
    bindStoreToChannel,
    broadcastToAllWindows,
    getWindowState,
    // Navigation
    loadRendererRoute,
    openExternalLinksInBrowser,
    registerAppHandlers,
    registerWindowControlsHandlers,
    restoreWindowPlacement,
    // IPC
    safeHandle,
    WINDOW_CONTROLS_CHANNELS,
}
