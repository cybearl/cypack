import type { IpcMainInvokeEvent } from "electron"
import { afterEach, describe, expect, test, vi } from "vitest"
import { safeHandle } from "@/electron/main/ipc"
import { safeInvoke } from "@/electron/preload/ipc"
import type { IpcResult } from "@/electron/shared"

/**
 * A handler registered through the mocked `ipcMain.handle`.
 */
type RegisteredHandler = (event: IpcMainInvokeEvent, ...args: unknown[]) => Promise<unknown>

const mocks = vi.hoisted(() => ({
    handlers: new Map<string, RegisteredHandler>(),
    invoke: vi.fn(),
}))

vi.mock("electron", () => ({
    ipcMain: {
        handle: (channel: string, handler: RegisteredHandler) => {
            mocks.handlers.set(channel, handler)
        },
    },
    ipcRenderer: {
        invoke: mocks.invoke,
    },
}))

/**
 * Calls the handler registered on a channel, as an invocation from a renderer would.
 * @param channel The channel to call.
 * @param args The arguments of the invocation.
 * @returns What the handler answered with.
 */
function callHandler(channel: string, ...args: unknown[]): Promise<unknown> {
    const handler = mocks.handlers.get(channel)
    if (!handler) throw new Error(`No handler registered on "${channel}"`)

    return handler({} as IpcMainInvokeEvent, ...args)
}

/**
 * Routes the mocked `ipcRenderer.invoke` to the handlers registered through `safeHandle`.
 */
function connectRendererToMain() {
    mocks.invoke.mockImplementation((channel: string, ...args: unknown[]) => callHandler(channel, ...args))
}

afterEach(() => {
    mocks.handlers.clear()
    mocks.invoke.mockReset()
    vi.restoreAllMocks()
})

describe("electron ipc", () => {
    describe("safeHandle", () => {
        test("It should answer with the value of the handler and its arguments", async () => {
            safeHandle("math:add", (_event, a: number, b: number) => a + b)

            expect(await callHandler("math:add", 2, 3)).toEqual({
                ok: true,
                value: 5,
            })
        })

        test("It should await an asynchronous handler", async () => {
            safeHandle("value:get", async () => "value")

            expect(await callHandler("value:get")).toEqual({
                ok: true,
                value: "value",
            })
        })

        test("It should answer with the name, message and code of a thrown error, without its stack", async () => {
            const onError = vi.fn()
            const error = Object.assign(new TypeError("File not found"), {
                code: "ENOENT",
                path: "/secret/path",
            })

            safeHandle(
                "file:read",
                () => {
                    throw error
                },
                { onError },
            )

            const result = (await callHandler("file:read")) as IpcResult<never>

            expect(result).toEqual({
                ok: false,
                error: {
                    name: "TypeError",
                    message: "File not found",
                    code: "ENOENT",
                },
            })
            expect(onError).toHaveBeenCalledExactlyOnceWith(error, "file:read")
        })

        test("It should answer with a rejected promise as a failure", async () => {
            safeHandle("value:get", () => Promise.reject(new Error("Rejected")), { onError: vi.fn() })

            expect(await callHandler("value:get")).toEqual({
                ok: false,
                error: {
                    name: "Error",
                    message: "Rejected",
                },
            })
        })

        test("It should turn a thrown value that isn't an error into a message", async () => {
            safeHandle(
                "value:get",
                () => {
                    throw "Plain failure"
                },
                { onError: vi.fn() },
            )

            expect(await callHandler("value:get")).toEqual({
                ok: false,
                error: {
                    name: "Error",
                    message: "Plain failure",
                },
            })
        })

        test("It should log the error through console.error by default", async () => {
            const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)
            const error = new Error("Broken")

            safeHandle("value:get", () => {
                throw error
            })
            await callHandler("value:get")

            expect(consoleError).toHaveBeenCalledOnce()
            expect(consoleError.mock.calls[0]).toContain(error)
        })

        test("It should still answer with a failure when the error logger throws", async () => {
            safeHandle(
                "value:get",
                () => {
                    throw new Error("Broken")
                },
                {
                    onError: () => {
                        throw new Error("Logger down")
                    },
                },
            )

            expect(await callHandler("value:get")).toEqual({
                ok: false,
                error: {
                    name: "Error",
                    message: "Broken",
                },
            })
        })

        test("It should not call the error logger on success", async () => {
            const onError = vi.fn()
            safeHandle("value:get", () => "value", { onError })

            await callHandler("value:get")

            expect(onError).not.toHaveBeenCalled()
        })
    })

    describe("safeInvoke", () => {
        test("It should unwrap the value of a successful result", async () => {
            connectRendererToMain()
            safeHandle("math:add", (_event, a: number, b: number) => a + b)

            expect(await safeInvoke<number>("math:add", 2, 3)).toBe(5)
            expect(mocks.invoke).toHaveBeenCalledExactlyOnceWith("math:add", 2, 3)
        })

        test("It should throw an error rebuilt with the name, message and code of a failure", async () => {
            connectRendererToMain()
            safeHandle(
                "file:read",
                () => {
                    throw Object.assign(new RangeError("Out of range"), { code: 42 })
                },
                { onError: vi.fn() },
            )

            const error = await safeInvoke("file:read").catch((reason: unknown) => reason)

            expect(error).toBeInstanceOf(Error)
            expect(error).toMatchObject({
                name: "RangeError",
                message: "Out of range",
                code: 42,
            })
        })

        test("It should leave the code out of the rebuilt error when the failure has none", async () => {
            mocks.invoke.mockResolvedValue({
                ok: false,
                error: {
                    name: "Error",
                    message: "Broken",
                },
            })

            const error = await safeInvoke("value:get").catch((reason: unknown) => reason)

            expect(error).toBeInstanceOf(Error)
            expect((error as Error).message).toBe("Broken")
            expect(error).not.toHaveProperty("code")
        })

        test("It should throw when the channel doesn't answer with an IpcResult", async () => {
            mocks.invoke.mockResolvedValue("raw value")

            await expect(safeInvoke("value:get")).rejects.toThrow(TypeError)
        })
    })
})
