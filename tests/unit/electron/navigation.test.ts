import type { BrowserWindow, HandlerDetails, WindowOpenHandlerResponse } from "electron"
import { afterEach, describe, expect, test, vi } from "vitest"
import { loadRendererRoute, openExternalLinksInBrowser } from "@/electron/main/navigation"

const mocks = vi.hoisted(() => ({
    app: {
        isPackaged: false,
    },
    openExternal: vi.fn(),
}))

vi.mock("electron", () => ({
    app: mocks.app,
    shell: {
        openExternal: mocks.openExternal,
    },
}))

/**
 * A window open handler, as given to "setWindowOpenHandler".
 */
type WindowOpenHandler = (details: HandlerDetails) => WindowOpenHandlerResponse

/**
 * Creates a fake window recording its window open handler and what it loads.
 * @returns The fake window, its recorded handler and its mocked load methods.
 */
function createWindow() {
    const recorded = {
        handler: null as WindowOpenHandler | null,
    }

    const loadURL = vi.fn(async (_url: string) => undefined)
    const loadFile = vi.fn(async (_filePath: string, _options?: { hash?: string }) => undefined)
    const window = {
        loadURL,
        loadFile,
        webContents: {
            setWindowOpenHandler: (handler: WindowOpenHandler) => {
                recorded.handler = handler
            },
        },
    } as unknown as BrowserWindow

    return {
        window,
        recorded,
        loadURL,
        loadFile,
    }
}

/**
 * Asks the recorded window open handler to open a URL.
 * @param handler The recorded window open handler.
 * @param url The URL a page tries to open.
 * @returns What the handler answered.
 */
function openUrl(handler: WindowOpenHandler | null, url: string): WindowOpenHandlerResponse {
    if (!handler) throw new Error("No window open handler was set")

    return handler({ url } as HandlerDetails)
}

afterEach(() => {
    mocks.app.isPackaged = false
    mocks.openExternal.mockReset()
    vi.unstubAllEnvs()
})

describe("electron navigation", () => {
    describe("openExternalLinksInBrowser", () => {
        test("It should open http and https links in the default browser and deny the new window", () => {
            mocks.openExternal.mockResolvedValue(undefined)
            const created = createWindow()

            openExternalLinksInBrowser(created.window)

            expect(openUrl(created.recorded.handler, "https://example.com/page")).toEqual({ action: "deny" })
            expect(openUrl(created.recorded.handler, "HTTP://example.com")).toEqual({ action: "deny" })
            expect(mocks.openExternal.mock.calls).toEqual([["https://example.com/page"], ["HTTP://example.com"]])
        })

        test("It should drop the links whose protocol isn't allowed, and the unparsable ones", () => {
            const created = createWindow()

            openExternalLinksInBrowser(created.window)

            for (const url of [
                "file:///C:/Windows/System32/calc.exe",
                "javascript:alert(1)",
                "ms-settings:",
                "not a url",
            ]) {
                expect(openUrl(created.recorded.handler, url)).toEqual({ action: "deny" })
            }

            expect(mocks.openExternal).not.toHaveBeenCalled()
        })

        test("It should only open the protocols given in the options", () => {
            mocks.openExternal.mockResolvedValue(undefined)
            const created = createWindow()

            openExternalLinksInBrowser(created.window, { protocols: ["MAILTO", "https:"] })
            openUrl(created.recorded.handler, "mailto:contact@example.com")
            openUrl(created.recorded.handler, "https://example.com")
            openUrl(created.recorded.handler, "http://example.com")

            expect(mocks.openExternal.mock.calls).toEqual([["mailto:contact@example.com"], ["https://example.com"]])
        })

        test("It should report a link the system fails to open", async () => {
            const error = new Error("No browser")
            const onError = vi.fn()
            mocks.openExternal.mockRejectedValue(error)
            const created = createWindow()

            openExternalLinksInBrowser(created.window, { onError })
            openUrl(created.recorded.handler, "https://example.com")
            await vi.waitFor(() => expect(onError).toHaveBeenCalled())

            expect(onError).toHaveBeenCalledExactlyOnceWith(error, "https://example.com")
        })
    })

    describe("loadRendererRoute", () => {
        test("It should load the dev server URL with the route as its hash", async () => {
            vi.stubEnv("ELECTRON_RENDERER_URL", "http://localhost:5173")
            const created = createWindow()

            await loadRendererRoute(created.window, {
                filePath: "/app/renderer/index.html",
                route: "/preferences",
            })

            expect(created.loadURL).toHaveBeenCalledExactlyOnceWith("http://localhost:5173#/preferences")
            expect(created.loadFile).not.toHaveBeenCalled()
        })

        test("It should load the dev server URL as it is without a route", async () => {
            vi.stubEnv("ELECTRON_RENDERER_URL", "http://localhost:5173")
            const created = createWindow()

            await loadRendererRoute(created.window, { filePath: "/app/renderer/index.html" })

            expect(created.loadURL).toHaveBeenCalledExactlyOnceWith("http://localhost:5173")
        })

        test("It should read the dev server URL from the environment variable given in the options", async () => {
            vi.stubEnv("ELECTRON_RENDERER_URL", "http://localhost:5173")
            vi.stubEnv("VITE_DEV_SERVER_URL", "http://localhost:3000")
            const created = createWindow()

            await loadRendererRoute(created.window, {
                filePath: "/app/renderer/index.html",
                route: "#/dialog",
                devServerUrlEnv: "VITE_DEV_SERVER_URL",
            })

            expect(created.loadURL).toHaveBeenCalledExactlyOnceWith("http://localhost:3000#/dialog")
        })

        test("It should load the built file with the route as its hash without a dev server", async () => {
            vi.stubEnv("ELECTRON_RENDERER_URL", "")
            const created = createWindow()

            await loadRendererRoute(created.window, {
                filePath: "/app/renderer/index.html",
                route: "/dialog",
            })
            await loadRendererRoute(created.window, { filePath: "/app/renderer/index.html" })

            expect(created.loadURL).not.toHaveBeenCalled()
            expect(created.loadFile.mock.calls).toEqual([
                ["/app/renderer/index.html", { hash: "/dialog" }],
                ["/app/renderer/index.html", undefined],
            ])
        })

        test("It should ignore the dev server once the app is packaged", async () => {
            vi.stubEnv("ELECTRON_RENDERER_URL", "http://attacker.example")
            mocks.app.isPackaged = true
            const created = createWindow()

            await loadRendererRoute(created.window, { filePath: "/app/renderer/index.html" })

            expect(created.loadURL).not.toHaveBeenCalled()
            expect(created.loadFile).toHaveBeenCalledOnce()
        })

        test("It should reject when the load fails", async () => {
            vi.stubEnv("ELECTRON_RENDERER_URL", "")
            const created = createWindow()
            created.loadFile.mockRejectedValueOnce(new Error("ERR_FILE_NOT_FOUND"))

            await expect(loadRendererRoute(created.window, { filePath: "/missing.html" })).rejects.toThrow(
                "ERR_FILE_NOT_FOUND",
            )
        })
    })
})
