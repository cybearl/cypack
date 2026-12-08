import { EventEmitter } from "node:events"
import type { BrowserWindow, Rectangle } from "electron"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import {
    attachWindowPlacementPersistence,
    restoreWindowPlacement,
    type WindowPlacement,
    type WindowPlacementStore,
} from "@/electron/main/placement"

const mocks = vi.hoisted(() => ({
    workArea: {
        x: 0,
        y: 0,
        width: 1920,
        height: 1040,
    },
    getDisplayMatching: vi.fn(),
}))

vi.mock("electron", () => ({
    screen: {
        getDisplayMatching: mocks.getDisplayMatching,
    },
}))

/**
 * A fake window, recording how it gets placed and emitting the events the persistence listens to.
 */
class FakeWindow extends EventEmitter {
    /**
     * The bounds the window reports while neither maximized nor in full screen.
     */
    normalBounds: Rectangle = {
        x: 100,
        y: 100,
        width: 1280,
        height: 800,
    }

    /**
     * Whether the window is maximized.
     */
    maximized = false

    /**
     * Whether the window is in full screen mode.
     */
    fullScreen = false

    /**
     * Whether the window is minimized.
     */
    minimized = false

    /**
     * Whether the window is destroyed.
     */
    destroyed = false

    setBounds = vi.fn()
    maximize = vi.fn()
    setFullScreen = vi.fn()

    /**
     * Reads the bounds of the window while neither maximized nor in full screen.
     * @returns The normal bounds.
     */
    getNormalBounds(): Rectangle {
        return this.normalBounds
    }

    /**
     * Reads whether the window is maximized.
     * @returns Whether the window is maximized.
     */
    isMaximized(): boolean {
        return this.maximized
    }

    /**
     * Reads whether the window is in full screen mode.
     * @returns Whether the window is in full screen mode.
     */
    isFullScreen(): boolean {
        return this.fullScreen
    }

    /**
     * Reads whether the window is minimized.
     * @returns Whether the window is minimized.
     */
    isMinimized(): boolean {
        return this.minimized
    }

    /**
     * Reads whether the window is destroyed.
     * @returns Whether the window is destroyed.
     */
    isDestroyed(): boolean {
        return this.destroyed
    }

    /**
     * Casts the fake window to the type the placement helpers take.
     * @returns The fake window as a `BrowserWindow`.
     */
    asBrowserWindow(): BrowserWindow {
        return this as unknown as BrowserWindow
    }
}

/**
 * Creates a store answering with the given placement.
 * @param placement The placement the store loads.
 * @returns The store, with mocked methods.
 */
function createStore(placement: Partial<WindowPlacement> | null = null) {
    return {
        load: vi.fn(async () => placement),
        save: vi.fn(async (_placement: WindowPlacement) => undefined),
    } satisfies WindowPlacementStore
}

beforeEach(() => {
    mocks.getDisplayMatching.mockReturnValue({ workArea: mocks.workArea })
})

afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    mocks.getDisplayMatching.mockReset()
})

describe("electron placement", () => {
    describe("restoreWindowPlacement", () => {
        test("It should restore bounds that fit on a display as they are", async () => {
            const window = new FakeWindow()
            const bounds = {
                x: 200,
                y: 150,
                width: 1024,
                height: 768,
            }

            await restoreWindowPlacement(
                window.asBrowserWindow(),
                createStore({
                    bounds,
                    isMaximized: false,
                    isFullScreen: false,
                }),
            )

            expect(mocks.getDisplayMatching).toHaveBeenCalledExactlyOnceWith(bounds)
            expect(window.setBounds).toHaveBeenCalledExactlyOnceWith(bounds)
            expect(window.maximize).not.toHaveBeenCalled()
            expect(window.setFullScreen).not.toHaveBeenCalled()
        })

        test("It should center a window saved on a display that is no longer attached", async () => {
            const window = new FakeWindow()

            await restoreWindowPlacement(
                window.asBrowserWindow(),
                createStore({
                    bounds: {
                        x: 4000,
                        y: 200,
                        width: 1000,
                        height: 600,
                    },
                }),
            )

            expect(window.setBounds).toHaveBeenCalledExactlyOnceWith({
                x: 460,
                y: 220,
                width: 1000,
                height: 600,
            })
        })

        test("It should center a window whose title bar sits above the display", async () => {
            const window = new FakeWindow()

            await restoreWindowPlacement(
                window.asBrowserWindow(),
                createStore({
                    bounds: {
                        x: 100,
                        y: -50,
                        width: 1000,
                        height: 600,
                    },
                }),
            )

            expect(window.setBounds).toHaveBeenCalledExactlyOnceWith({
                x: 460,
                y: 220,
                width: 1000,
                height: 600,
            })
        })

        test("It should shrink a window larger than the display it lands on", async () => {
            const window = new FakeWindow()

            await restoreWindowPlacement(
                window.asBrowserWindow(),
                createStore({
                    bounds: {
                        x: 0,
                        y: 0,
                        width: 2560,
                        height: 1440,
                    },
                }),
            )

            expect(window.setBounds).toHaveBeenCalledExactlyOnceWith({
                x: 0,
                y: 0,
                width: 1920,
                height: 1040,
            })
        })

        test("It should fit a window onto the work area of a secondary display", async () => {
            const window = new FakeWindow()
            mocks.getDisplayMatching.mockReturnValue({
                workArea: {
                    x: -1280,
                    y: 0,
                    width: 1280,
                    height: 984,
                },
            })

            await restoreWindowPlacement(
                window.asBrowserWindow(),
                createStore({
                    bounds: {
                        x: -1250,
                        y: 980,
                        width: 1600,
                        height: 900,
                    },
                }),
            )

            expect(window.setBounds).toHaveBeenCalledExactlyOnceWith({
                x: -1280,
                y: 42,
                width: 1280,
                height: 900,
            })
        })

        test("It should restore the maximized state after the bounds", async () => {
            const window = new FakeWindow()

            await restoreWindowPlacement(
                window.asBrowserWindow(),
                createStore({
                    bounds: {
                        x: 200,
                        y: 150,
                        width: 1024,
                        height: 768,
                    },
                    isMaximized: true,
                    isFullScreen: false,
                }),
            )

            expect(window.setBounds).toHaveBeenCalledOnce()
            expect(window.maximize).toHaveBeenCalledOnce()
            expect(window.setBounds.mock.invocationCallOrder[0]).toBeLessThan(
                window.maximize.mock.invocationCallOrder[0],
            )
        })

        test("It should restore the full screen state over the maximized one", async () => {
            const window = new FakeWindow()

            await restoreWindowPlacement(
                window.asBrowserWindow(),
                createStore({
                    bounds: null,
                    isMaximized: true,
                    isFullScreen: true,
                }),
            )

            expect(window.setBounds).not.toHaveBeenCalled()
            expect(window.setFullScreen).toHaveBeenCalledExactlyOnceWith(true)
            expect(window.maximize).not.toHaveBeenCalled()
        })

        test("It should ignore unusable bounds and a missing placement", async () => {
            const window = new FakeWindow()

            await restoreWindowPlacement(
                window.asBrowserWindow(),
                createStore({
                    bounds: {
                        x: Number.NaN,
                        y: 0,
                        width: 800,
                        height: 600,
                    },
                }),
            )
            await restoreWindowPlacement(
                window.asBrowserWindow(),
                createStore({
                    bounds: {
                        x: 0,
                        y: 0,
                        width: 0,
                        height: 600,
                    },
                }),
            )
            await restoreWindowPlacement(window.asBrowserWindow(), createStore(null))

            expect(window.setBounds).not.toHaveBeenCalled()
            expect(window.maximize).not.toHaveBeenCalled()
            expect(window.setFullScreen).not.toHaveBeenCalled()
        })

        test("It should report a failed load and leave the window as it is", async () => {
            const window = new FakeWindow()
            const onError = vi.fn()
            const error = new Error("Unreadable")

            await restoreWindowPlacement(
                window.asBrowserWindow(),
                {
                    load: () => Promise.reject(error),
                    save: vi.fn(),
                },
                { onError },
            )

            expect(onError).toHaveBeenCalledExactlyOnceWith(error)
            expect(window.setBounds).not.toHaveBeenCalled()
        })
    })

    describe("attachWindowPlacementPersistence", () => {
        test("It should save the placement once a move has settled", () => {
            vi.useFakeTimers()
            const window = new FakeWindow()
            const store = createStore()

            attachWindowPlacementPersistence(window.asBrowserWindow(), store, { saveDebounceMs: 100 })
            window.emit("move")
            window.emit("resize")
            vi.advanceTimersByTime(99)
            expect(store.save).not.toHaveBeenCalled()

            window.maximized = true
            vi.advanceTimersByTime(1)

            expect(store.save).toHaveBeenCalledExactlyOnceWith({
                bounds: {
                    x: 100,
                    y: 100,
                    width: 1280,
                    height: 800,
                },
                isMaximized: true,
                isFullScreen: false,
            })
        })

        test("It should save right away when the window closes, dropping the pending save", () => {
            vi.useFakeTimers()
            const window = new FakeWindow()
            const store = createStore()

            attachWindowPlacementPersistence(window.asBrowserWindow(), store)
            window.emit("resize")
            window.emit("close")
            vi.runAllTimers()

            expect(store.save).toHaveBeenCalledOnce()
        })

        test("It should not save a minimized or destroyed window", () => {
            const window = new FakeWindow()
            const store = createStore()

            attachWindowPlacementPersistence(window.asBrowserWindow(), store)
            window.minimized = true
            window.emit("close")
            window.minimized = false
            window.destroyed = true
            window.emit("close")

            expect(store.save).not.toHaveBeenCalled()
        })

        test("It should report a rejected save instead of leaving it unhandled", async () => {
            const onError = vi.fn()
            const unhandledRejection = vi.fn()
            const error = new Error("Disk full")
            const window = new FakeWindow()

            process.on("unhandledRejection", unhandledRejection)

            try {
                attachWindowPlacementPersistence(
                    window.asBrowserWindow(),
                    {
                        load: () => null,
                        save: () => Promise.reject(error),
                    },
                    { onError },
                )
                window.emit("close")

                // Leave the rejection enough turns of the event loop to be reported if it were unhandled
                await new Promise(resolve => setTimeout(resolve, 10))
            } finally {
                process.off("unhandledRejection", unhandledRejection)
            }

            expect(onError).toHaveBeenCalledExactlyOnceWith(error)
            expect(unhandledRejection).not.toHaveBeenCalled()
        })

        test("It should report a save that throws synchronously", () => {
            const onError = vi.fn()
            const error = new Error("Not ready")
            const window = new FakeWindow()

            attachWindowPlacementPersistence(
                window.asBrowserWindow(),
                {
                    load: () => null,
                    save: () => {
                        throw error
                    },
                },
                { onError },
            )

            expect(() => window.emit("close")).not.toThrow()
            expect(onError).toHaveBeenCalledExactlyOnceWith(error)
        })
    })
})
