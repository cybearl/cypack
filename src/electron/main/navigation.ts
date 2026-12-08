import { app, type BrowserWindow, shell } from "electron"

/**
 * The options of `loadRendererRoute`.
 */
export type LoadRendererRouteOptions = {
    /**
     * The absolute path of the built renderer HTML file, resolved from the main bundle of the app
     * (e.g. `path.join(__dirname, "..", "renderer", "index.html")`).
     */
    filePath: string

    /**
     * The hash route to load, with its leading slash (e.g. `"/preferences"`), optional, defaults to none.
     */
    route?: string

    /**
     * The environment variable holding the URL of the dev server, ignored once the app is packaged
     * (optional, defaults to `"ELECTRON_RENDERER_URL"`, as set by electron-vite).
     */
    devServerUrlEnv?: string
}

/**
 * The options of `openExternalLinksInBrowser`.
 */
export type OpenExternalLinksOptions = {
    /**
     * The protocols of the links opened in the default browser, any other link is dropped
     * (optional, defaults to `["http:", "https:"]`).
     */
    protocols?: string[]

    /**
     * Called when the system fails to open an allowed link (optional, defaults to logging it through `console.error`).
     */
    onError?: (error: unknown, url: string) => void
}

/**
 * The protocols opened in the default browser by default.
 */
const DEFAULT_EXTERNAL_PROTOCOLS = ["http:", "https:"]

/**
 * Loads the renderer into a window, from the dev server while the app isn't packaged and its URL is set,
 * otherwise from the built HTML file, with an optional hash route, rejecting when the load fails.
 * @param window The window to load the renderer into.
 * @param options The options of the load.
 */
export function loadRendererRoute(window: BrowserWindow, options: LoadRendererRouteOptions): Promise<void> {
    const route = options.route?.replace(/^#/, "") ?? ""
    const devServerUrl = app.isPackaged ? undefined : process.env[options.devServerUrlEnv ?? "ELECTRON_RENDERER_URL"]

    if (devServerUrl) return window.loadURL(route ? `${devServerUrl}#${route}` : devServerUrl)

    return window.loadFile(options.filePath, route ? { hash: route } : undefined)
}

/**
 * Turns a protocol into the form `URL.protocol` reads, lowercase and ending with a colon.
 * @param protocol The protocol, with or without its colon.
 * @returns The normalized protocol.
 */
function normalizeProtocol(protocol: string): string {
    const lowercase = protocol.toLowerCase()
    return lowercase.endsWith(":") ? lowercase : `${lowercase}:`
}

/**
 * Logs a link the system failed to open through `console.error`, the default `onError`
 * of `openExternalLinksInBrowser`.
 * @param error The error the system failed with.
 * @param url The link that couldn't be opened.
 */
function logOpenExternalError(error: unknown, url: string) {
    console.error(`[electron] Failed to open "${url}" in the default browser:`, error)
}

/**
 * Denies every new window a page tries to open (e.g. a `target="_blank"` link), opening its URL
 * in the default browser instead when its protocol is allowed.
 * @param window The window whose pages get their new windows redirected.
 * @param options The options of the redirection (optional).
 */
export function openExternalLinksInBrowser(window: BrowserWindow, options?: OpenExternalLinksOptions) {
    const protocols = new Set((options?.protocols ?? DEFAULT_EXTERNAL_PROTOCOLS).map(normalizeProtocol))
    const onError = options?.onError ?? logOpenExternalError

    window.webContents.setWindowOpenHandler(details => {
        let protocol: string | null = null

        try {
            protocol = new URL(details.url).protocol
        } catch {
            // An unparsable URL is never opened
        }

        if (protocol && protocols.has(protocol)) {
            shell.openExternal(details.url).catch(error => onError(error, details.url))
        }

        return { action: "deny" }
    })
}
