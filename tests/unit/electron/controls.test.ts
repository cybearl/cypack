import { EventEmitter } from "node:events"
import type { BrowserWindow } from "electron"
import { afterEach, describe, expect, test, vi } from "vitest"
import { registerAppHandlers } from "@/electron/main/app"
import { attachWindowStateBroadcaster, registerWindowControlsHandlers } from "@/electron/main/windows"
import { createAppApi } from "@/electron/preload/app"
import { createWindowControlsApi } from "@/electron/preload/windows"
import { WINDOW_CONTROLS_CHANNELS } from "@/electron/shared"

/**
 * A listener registered on the mocked main or renderer IPC.
 */
type IpcListener = (event: { sender?: unknown; returnValue?: unknown }, ...args: unknown[]) => unknown

const mocks = vi.hoisted(() => {
    const rendererListeners = new Map<string, Set<IpcListener>>()

    return {
        mainHandlers: new Map<string, IpcListener>(),
        mainListeners: new Map<string, IpcListener>(),
        rendererListeners,
        windowFromSender: { current: null as unknown },
        version: "2.0.0",
    }
})

vi.mock("electron", () => ({
    app: {
        getVersion: () => mocks.version,
    },
    BrowserWindow: {
        fromWebContents: () => mocks.windowFromSender.current,
    },
    ipcMain: {
        handle: (channel: string, listener: IpcListener) => {
            mocks.mainHandlers.set(channel, listener)
        },
        on: (channel: string, listener: IpcListener) => {
            mocks.mainListeners.set(channel, listener)
        },
    },
    ipcRenderer: {
        invoke: async (channel: string, ...args: unknown[]) =>
            mocks.mainHandlers.get(channel)?.({ sender: {} }, ...args),
        send: (channel: string, ...args: unknown[]) => {
            mocks.mainListeners.get(channel)?.({ sender: {} }, ...args)
        },
        sendSync: (channel: string, ...args: unknown[]) => {
            const event: { returnValue?: unknown } = {}
            mocks.mainListeners.get(channel)?.(event, ...args)

            return event.returnValue
        },
        on: (channel: string, listener: IpcListener) => {
            const listeners = mocks.rendererListeners.get(channel) ?? new Set()
            listeners.add(listener)
            mocks.rendererListeners.set(channel, listeners)
        },
        off: (channel: string, listener: IpcListener) => {
            mocks.rendererListeners.get(channel)?.delete(listener)
        },
    },
}))

/**
 * A fake window with a state that can be changed, sending to its renderer through the mocked IPC.
 */
class FakeWindow extends EventEmitter {
    /**
     * Whether the window is maximized.
     */
    maximized = false

    /**
     * Whether the window is destroyed.
     */
    destroyed = false

    minimize = vi.fn()
    close = vi.fn()

    /**
     * The contents of the window, delivering what is sent to the listeners of the mocked renderer.
     */
    webContents = {
        isDestroyed: () => false,
        send: (channel: string, ...args: unknown[]) => {
            mocks.rendererListeners.get(channel)?.forEach(listener => {
                listener({}, ...args)
            })
        },
    }

    /**
     * Maximizes the window.
     */
    maximize() {
        this.maximized = true
        this.emit("maximize")
    }

    /**
     * Restores the window from its maximized state.
     */
    unmaximize() {
        this.maximized = false
        this.emit("unmaximize")
    }

    /**
     * Reads whether the window is maximized.
     * @returns Whether the window is maximized.
     */
    isMaximized(): boolean {
        return this.maximized
    }

    /**
     * Reads whether the window has the focus.
     * @returns Always `true`.
     */
    isFocused(): boolean {
        return true
    }

    /**
     * Reads whether the window is shown.
     * @returns Always `true`.
     */
    isVisible(): boolean {
        return true
    }

    /**
     * Reads whether the window is minimized.
     * @returns Always `false`.
     */
    isMinimized(): boolean {
        return false
    }

    /**
     * Reads whether the window is in full screen mode.
     * @returns Always `false`.
     */
    isFullScreen(): boolean {
        return false
    }

    /**
     * Reads whether the window is destroyed.
     * @returns Whether the window is destroyed.
     */
    isDestroyed(): boolean {
        return this.destroyed
    }

    /**
     * Casts the fake window to the type the window helpers take.
     * @returns The fake window as a `BrowserWindow`.
     */
    asBrowserWindow(): BrowserWindow {
        return this as unknown as BrowserWindow
    }
}

afterEach(() => {
    mocks.mainHandlers.clear()
    mocks.mainListeners.clear()
    mocks.rendererListeners.clear()
    mocks.windowFromSender.current = null
})

describe("electron controls", () => {
    describe("window controls", () => {
        test("It should read the state of the calling window", async () => {
            const window = new FakeWindow()
            mocks.windowFromSender.current = window
            registerWindowControlsHandlers()

            expect(await createWindowControlsApi().getState()).toEqual({
                isFocused: true,
                isVisible: true,
                isMinimized: false,
                isMaximized: false,
                isFullScreen: false,
            })
        })

        test("It should answer with null when the page isn't owned by a window", async () => {
            registerWindowControlsHandlers()

            expect(await createWindowControlsApi().getState()).toBeNull()
        })

        test("It should minimize, toggle the maximized state of and close the calling window", () => {
            const window = new FakeWindow()
            mocks.windowFromSender.current = window
            registerWindowControlsHandlers()
            const api = createWindowControlsApi()

            api.minimize()
            api.toggleMaximize()
            expect(window.maximized).toBe(true)

            api.toggleMaximize()
            expect(window.maximized).toBe(false)

            api.close()
            expect(window.minimize).toHaveBeenCalledOnce()
            expect(window.close).toHaveBeenCalledOnce()
        })

        test("It should broadcast state changes until the subscriber unsubscribes", () => {
            const window = new FakeWindow()
            const callback = vi.fn()
            attachWindowStateBroadcaster(window.asBrowserWindow())

            const unsubscribe = createWindowControlsApi().onStateChange(callback)
            window.maximize()
            unsubscribe()
            window.unmaximize()

            expect(callback).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ isMaximized: true }))
        })

        test("It should not broadcast to a destroyed window", () => {
            const window = new FakeWindow()
            const callback = vi.fn()
            attachWindowStateBroadcaster(window.asBrowserWindow())
            createWindowControlsApi().onStateChange(callback)

            window.destroyed = true
            window.emit("focus")

            expect(callback).not.toHaveBeenCalled()
        })

        test("It should use the channels given in the options on both sides", () => {
            const window = new FakeWindow()
            const options = {
                channels: {
                    stateChanged: "custom:state",
                    close: "custom:close",
                },
            }
            const callback = vi.fn()
            mocks.windowFromSender.current = window
            registerWindowControlsHandlers(options)
            attachWindowStateBroadcaster(window.asBrowserWindow(), options)

            const api = createWindowControlsApi(options)
            api.onStateChange(callback)
            window.emit("blur")
            api.close()

            expect(mocks.mainListeners.has("custom:close")).toBe(true)
            expect(mocks.mainListeners.has(WINDOW_CONTROLS_CHANNELS.close)).toBe(false)
            expect(mocks.mainListeners.has(WINDOW_CONTROLS_CHANNELS.minimize)).toBe(true)
            expect(callback).toHaveBeenCalledOnce()
            expect(window.close).toHaveBeenCalledOnce()
        })
    })

    describe("application information", () => {
        test("It should read the version and consume the first load once", () => {
            registerAppHandlers()

            expect(createAppApi()).toEqual({
                version: "2.0.0",
                isFirstLoad: true,
            })
            expect(createAppApi()).toEqual({
                version: "2.0.0",
                isFirstLoad: false,
            })
        })

        test("It should track the first load per registration", () => {
            registerAppHandlers()
            createAppApi()
            registerAppHandlers()

            expect(createAppApi().isFirstLoad).toBe(true)
        })
    })
})
