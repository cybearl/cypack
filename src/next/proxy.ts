import type { NextRequest } from "next/server.js"
import { NextResponse } from "next/server.js"
import { fullyPermissiveCspHeader } from "@/main/middleware"
import { NONCE_HEADER_NAME } from "@/main/nonce"
import type { CGASStatusString } from "@/main/types/cgas"

/**
 * Sources keyed by Content Security Policy directive (e.g. `{ "connect-src": ["https://api.example.com"] }`).
 */
export type CspSources = Readonly<Record<string, readonly string[]>>

/**
 * The options of `buildCspHeader`.
 */
export type CspHeaderOptions = {
    /**
     * The nonce allowing the scripts of the page, generated anew for each request.
     */
    nonce: string

    /**
     * Whether to build the strict policy, the fully permissive one being returned otherwise
     * (optional, defaults to `process.env.NODE_ENV === "production"`).
     */
    isProduction?: boolean

    /**
     * The URLs of the app, whose subdomains are allowed to connect to, as an array or a comma-separated
     * list (e.g. `PUBLIC_ENV.appUrl`), "https://app.com" allowing "https://*.app.com" (optional).
     */
    appUrls?: string | readonly string[]

    /**
     * The sources to add to each directive, after the default ones, an unknown directive being
     * added to the policy (optional).
     */
    extraSources?: CspSources
}

/**
 * The statuses of the app that take the pages offline, `enabled` being the only one serving them.
 */
type OfflineStatus = Exclude<CGASStatusString, "enabled">

/**
 * The options of `createSecurityProxy`.
 */
export type SecurityProxyOptions = {
    /**
     * The status of the app (e.g. `PUBLIC_ENV.appStatus`), every page being rewritten
     * to the status page of the current status unless it is `enabled`.
     */
    appStatus: CGASStatusString

    /**
     * The options of the Content Security Policy, the nonce aside (optional).
     */
    csp?: Omit<CspHeaderOptions, "nonce">

    /**
     * The page served for each offline status, merged over the defaults
     * (optional, defaults to "/coming-soon" while in development, "/unavailable" otherwise).
     */
    statusPaths?: Partial<Record<OfflineStatus, string>>

    /**
     * Whether a request to a status page is redirected to "/" while the app is enabled
     * (optional, defaults to `true`).
     */
    redirectStatusPaths?: boolean

    /**
     * The headers set on every response along with the policy, merged over the defaults, `null`
     * removing one (optional, defaults to `nosniff` and a two-year HSTS with preload).
     */
    headers?: Readonly<Record<string, string | null>>
}

/**
 * The page served for each offline status.
 */
const DEFAULT_STATUS_PATHS: Record<OfflineStatus, string> = {
    "in-development": "/coming-soon",
    "in-maintenance": "/unavailable",
    disabled: "/unavailable",
}

/**
 * The headers set on every response along with the policy.
 */
const DEFAULT_RESPONSE_HEADERS: Readonly<Record<string, string>> = {
    "X-Content-Type-Options": "nosniff",
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
}

/**
 * Turns the URLs of the app into the sources allowing their subdomains, "https://app.com"
 * giving "https://*.app.com" (the app itself being allowed by `'self'`).
 * @param appUrls The URLs of the app, as an array or a comma-separated list.
 * @returns The sources allowing the subdomains of the app.
 */
function getAppSubdomainSources(appUrls: string | readonly string[]): string[] {
    const urls = typeof appUrls === "string" ? appUrls.split(",") : appUrls

    return urls
        .map(url => url.trim())
        .filter(url => url !== "")
        .map(url => `https://${url.replace(/^https?:\/\//, "*.")}`)
}

/**
 * Lists the directives of the strict policy, in order, with their default sources: Cybearl's analytics,
 * the Iconify API, Google Fonts and YouTube embeds being allowed.
 * @param nonce The nonce allowing the scripts of the page.
 * @param appSubdomainSources The sources allowing the subdomains of the app.
 * @returns The sources keyed by directive.
 */
function getDefaultCspSources(nonce: string, appSubdomainSources: readonly string[]): CspSources {
    return {
        "default-src": ["'none'"],
        "connect-src": [
            "'self'",
            ...appSubdomainSources,
            "https://*.cybearl.com",
            "https://cybearl.com",
            "https://code.iconify.design",
            "https://api.iconify.design",
            "https://api.unisvg.com",
            "https://api.simplesvg.com",
        ],
        "script-src": ["'strict-dynamic'", `'nonce-${nonce}'`],
        "style-src": ["'self'", "'unsafe-inline'", "*.googleapis.com", "*.gstatic.com"],
        "font-src": ["'self'", "*.googleapis.com", "*.gstatic.com"],
        "img-src": ["'self'", "blob:", "data:"],
        "object-src": ["'none'"],
        "base-uri": ["'self'"],
        "form-action": ["'self'"],
        "frame-src": ["'self'", "*.youtube.com"],
        "frame-ancestors": ["'self'"],
        "manifest-src": ["'self'"],
        "media-src": ["'self'"],
        "worker-src": ["'self'"],
        "upgrade-insecure-requests": [],
    }
}

/**
 * Builds the Content Security Policy of a page: a strict nonce-based policy in production,
 * extended with the subdomains of the app and extra sources, or `fullyPermissiveCspHeader` otherwise.
 * @param options The nonce, the environment, the URLs of the app and the extra sources.
 * @returns The value of the `Content-Security-Policy` header.
 */
export function buildCspHeader(options: CspHeaderOptions): string {
    if (!(options.isProduction ?? process.env.NODE_ENV === "production")) return fullyPermissiveCspHeader

    const directives: Record<string, readonly string[]> = {
        ...getDefaultCspSources(options.nonce, options.appUrls ? getAppSubdomainSources(options.appUrls) : []),
    }

    for (const [name, sources] of Object.entries(options.extraSources ?? {})) {
        directives[name] = [...(directives[name] ?? []), ...sources]
    }

    // A source listed twice changes nothing, so the defaults can be repeated harmlessly
    return Object.entries(directives)
        .map(([name, sources]) => `${[name, ...new Set(sources)].join(" ")};`)
        .join(" ")
}

/**
 * Creates the Next.js proxy securing every page: it sets a nonce-based Content Security Policy
 * and the `x-nonce` request header, rewrites to the status pages while the app is offline,
 * and sets the policy and the security headers on the response.
 * @param options The status of the app, the policy, the status pages and the response headers.
 * @returns The proxy, to export as `proxy` from the proxy file of the app, which must keep its own
 * `export const config = { matcher }` as Next.js reads it statically from that file.
 */
export function createSecurityProxy(options: SecurityProxyOptions): (request: NextRequest) => NextResponse {
    const statusPaths = { ...DEFAULT_STATUS_PATHS, ...options.statusPaths }
    const responseHeaders = Object.entries({ ...DEFAULT_RESPONSE_HEADERS, ...options.headers })

    /**
     * Routes a request: a status page is redirected to "/" while the app is enabled,
     * and every page is rewritten to the status page of the current status otherwise.
     * @param request The incoming request.
     * @param requestHeaders The headers of the request, holding the policy and the nonce.
     * @returns The response, without the security headers yet.
     */
    function route(request: NextRequest, requestHeaders: Headers): NextResponse {
        if (options.appStatus === "enabled") {
            const isStatusPath = Object.values(statusPaths).includes(request.nextUrl.pathname)
            if (isStatusPath && (options.redirectStatusPaths ?? true)) {
                return NextResponse.redirect(new URL("/", request.url))
            }

            return NextResponse.next({ request: { headers: requestHeaders } })
        }

        // An unknown status (e.g. a mistyped environment variable) leaves the path as it is
        const statusPath = statusPaths[options.appStatus] as string | undefined
        const url = request.nextUrl.clone()
        if (statusPath) url.pathname = statusPath

        return NextResponse.rewrite(url, { request: { headers: requestHeaders } })
    }

    return request => {
        const nonce = globalThis.crypto.randomUUID()
        const cspHeader = buildCspHeader({ ...options.csp, nonce })

        const requestHeaders = new Headers(request.headers)
        requestHeaders.set("Content-Security-Policy", cspHeader)
        requestHeaders.set(NONCE_HEADER_NAME, nonce)

        const response = route(request, requestHeaders)
        response.headers.set("Content-Security-Policy", cspHeader)

        for (const [name, value] of responseHeaders) {
            if (value !== null) response.headers.set(name, value)
        }

        return response
    }
}
