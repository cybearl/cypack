import { type IpcMainInvokeEvent, ipcMain } from "electron"
import type { IpcErrorInfo, IpcResult } from "@/electron/shared"

/**
 * The options of `safeHandle`.
 */
export type SafeHandleOptions = {
    /**
     * Called with the error thrown by the handler and the channel, a throwing `onError` is ignored
     * (optional, defaults to logging both through `console.error`).
     */
    onError?: (error: unknown, channel: string) => void
}

/**
 * Logs a failed handler through `console.error`, the default `onError` of `safeHandle`.
 * @param error The error thrown by the handler.
 * @param channel The channel of the handler.
 */
function logHandlerError(error: unknown, channel: string) {
    console.error(`[ipc] "${channel}" failed:`, error)
}

/**
 * Reduces a thrown value to what can safely cross to the renderer: its name, message and code,
 * leaving the stack trace and any other property behind.
 * @param error The thrown value.
 * @returns The error information to send.
 */
function toIpcErrorInfo(error: unknown): IpcErrorInfo {
    if (!(error instanceof Error)) {
        return {
            name: "Error",
            message: String(error),
        }
    }

    const info: IpcErrorInfo = {
        name: error.name || "Error",
        message: error.message,
    }

    const code = (error as { code?: unknown }).code
    if (typeof code === "string" || typeof code === "number") info.code = code

    return info
}

/**
 * Registers an `ipcMain.handle` handler that answers with an `IpcResult` instead of rejecting,
 * the error is reported to `onError` and only its name, message and code reach the renderer.
 * @param channel The channel to handle.
 * @param handler The handler, which may return a value or a promise of one.
 * @param options The options of the handler (optional).
 */
export function safeHandle<Args extends unknown[], T>(
    channel: string,
    handler: (event: IpcMainInvokeEvent, ...args: Args) => Promise<T> | T,
    options?: SafeHandleOptions,
): void {
    const onError = options?.onError ?? logHandlerError

    ipcMain.handle(channel, async (event, ...args): Promise<IpcResult<T>> => {
        try {
            return {
                ok: true,
                value: await handler(event, ...(args as Args)),
            }
        } catch (error) {
            try {
                onError(error, channel)
            } catch {
                // A failing logger must not turn the answer into a rejection
            }

            return {
                ok: false,
                error: toIpcErrorInfo(error),
            }
        }
    })
}
