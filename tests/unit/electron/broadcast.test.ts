import { afterEach, describe, expect, test, vi } from "vitest"
import { bindStoreToChannel, broadcastToAllWindows } from "@/electron/main/broadcast"
import ObservableStore from "@/main/observable"

/**
 * A fake window, exposing what the broadcast reads and recording what it sends.
 */
type FakeWindow = {
    isDestroyed: () => boolean
    webContents: {
        isDestroyed: () => boolean
        send: ReturnType<typeof vi.fn>
    }
}

const mocks = vi.hoisted(() => ({
    windows: [] as FakeWindow[],
}))

vi.mock("electron", () => ({
    BrowserWindow: {
        getAllWindows: () => mocks.windows,
    },
}))

/**
 * Creates a fake window and adds it to the open windows.
 * @param isDestroyed Whether the window is destroyed.
 * @param isContentsDestroyed Whether its contents are destroyed.
 * @returns The fake window.
 */
function openWindow(isDestroyed = false, isContentsDestroyed = false): FakeWindow {
    const window: FakeWindow = {
        isDestroyed: () => isDestroyed,
        webContents: {
            isDestroyed: () => isContentsDestroyed,
            send: vi.fn(),
        },
    }

    mocks.windows.push(window)

    return window
}

afterEach(() => {
    mocks.windows.length = 0
})

describe("electron broadcast", () => {
    describe("broadcastToAllWindows", () => {
        test("It should send the payload to every open window", () => {
            const first = openWindow()
            const second = openWindow()

            broadcastToAllWindows("state:changed", { count: 1 })

            expect(first.webContents.send).toHaveBeenCalledExactlyOnceWith("state:changed", { count: 1 })
            expect(second.webContents.send).toHaveBeenCalledExactlyOnceWith("state:changed", { count: 1 })
        })

        test("It should skip the destroyed windows and the windows whose contents are destroyed", () => {
            const destroyed = openWindow(true)
            const destroyedContents = openWindow(false, true)
            const alive = openWindow()

            broadcastToAllWindows("state:changed", "payload")

            expect(destroyed.webContents.send).not.toHaveBeenCalled()
            expect(destroyedContents.webContents.send).not.toHaveBeenCalled()
            expect(alive.webContents.send).toHaveBeenCalledExactlyOnceWith("state:changed", "payload")
        })

        test("It should do nothing without any open window", () => {
            expect(() => broadcastToAllWindows("state:changed", "payload")).not.toThrow()
        })
    })

    describe("bindStoreToChannel", () => {
        test("It should broadcast each new state of an ObservableStore, not the current one", () => {
            const window = openWindow()
            const store = new ObservableStore({
                count: 0,
                label: "",
            })

            bindStoreToChannel(store, "store:changed")
            expect(window.webContents.send).not.toHaveBeenCalled()

            store.set({ count: 1 })

            expect(window.webContents.send).toHaveBeenCalledExactlyOnceWith("store:changed", {
                count: 1,
                label: "",
            })
        })

        test("It should re-broadcast the current state when the store emits", () => {
            const window = openWindow()
            const store = new ObservableStore({ count: 3 })

            bindStoreToChannel(store, "store:changed")
            store.emit()

            expect(window.webContents.send).toHaveBeenCalledExactlyOnceWith("store:changed", { count: 3 })
        })

        test("It should stop broadcasting once unsubscribed", () => {
            const window = openWindow()
            const store = new ObservableStore({ count: 0 })

            const unsubscribe = bindStoreToChannel(store, "store:changed")
            store.set({ count: 1 })
            unsubscribe()
            store.set({ count: 2 })

            expect(window.webContents.send).toHaveBeenCalledExactlyOnceWith("store:changed", { count: 1 })
        })

        test("It should accept any store with a subscribe method", () => {
            const window = openWindow()
            const listeners = new Set<(value: string) => void>()
            const store = {
                subscribe: (listener: (value: string) => void) => {
                    listeners.add(listener)
                    return () => listeners.delete(listener)
                },
            }

            const unsubscribe = bindStoreToChannel(store, "store:changed")
            listeners.forEach(listener => {
                listener("next")
            })
            unsubscribe()

            expect(window.webContents.send).toHaveBeenCalledExactlyOnceWith("store:changed", "next")
            expect(listeners.size).toBe(0)
        })
    })
})
