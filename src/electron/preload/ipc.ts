import { ipcRenderer } from "electron"
import type { IpcErrorInfo, IpcResult } from "@/electron/shared"

/**
 * An error rebuilt from the `IpcErrorInfo` a `safeHandle` handler answered with.
 */
export type IpcError = Error & {
    /**
     * The code of the original error, when it had one.
     */
    code?: string | number
}

/**
 * Checks that a value has the shape of an `IpcResult`.
 * @param value The value to check.
 * @returns Whether the value is an `IpcResult`.
 */
function isIpcResult(value: unknown): value is IpcResult<unknown> {
    return typeof value === "object" && value !== null && typeof (value as { ok?: unknown }).ok === "boolean"
}

/**
 * Rebuilds the error a handler failed with from its name, message and code.
 * @param info The error information sent by the handler.
 * @returns The rebuilt error.
 */
function toIpcError(info: IpcErrorInfo): IpcError {
    const error: IpcError = new Error(info.message)

    error.name = info.name
    if (info.code !== undefined) error.code = info.code

    return error
}

/**
 * Invokes a channel registered with `safeHandle` and unwraps its `IpcResult`, throwing an error rebuilt
 * with the original name, message and code on failure (the context bridge only lets its message through).
 * @param channel The channel to invoke.
 * @param args The arguments passed to the handler.
 * @returns The value the handler returned.
 */
export async function safeInvoke<T>(channel: string, ...args: unknown[]): Promise<T> {
    const result: unknown = await ipcRenderer.invoke(channel, ...args)

    if (!isIpcResult(result)) {
        throw new TypeError(
            `The "${channel}" channel didn't answer with an IpcResult, is it registered with safeHandle?`,
        )
    }

    if (!result.ok) throw toIpcError(result.error)

    return result.value as T
}
