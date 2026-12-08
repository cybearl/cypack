import { NextRequest, NextResponse } from "next/server.js"
import { afterEach, describe, expect, test, vi } from "vitest"
import { fullyPermissiveCspHeader } from "@/main/middleware"
import type { CGASStatusString } from "@/main/types/cgas"
import { buildCspHeader, createSecurityProxy, type SecurityProxyOptions } from "@/next/proxy"

/**
 * The options a proxy of one of the apps was built from.
 */
type ReferenceProxyOptions = {
    appStatus: CGASStatusString
    appUrl: string
    nodeEnv: string
    redirectStatusPaths: boolean
}

/**
 * Builds the policy the way the proxy files of the apps did, to check that the shared one matches it.
 * @param nonce The nonce of the request.
 * @param appUrl The URLs of the app, comma-separated.
 * @param nodeEnv The environment of the app.
 * @returns The policy of the apps.
 */
function getReferenceCspHeader(nonce: string, appUrl: string, nodeEnv: string): string {
    const domains = appUrl.split(",")
    const wildcardDomains = domains.map(domain => `https://${domain.replace(/^https?:\/\//, "*.")}`).join(" ")
    const cybearlDomains = "https://*.cybearl.com https://cybearl.com"
    const iconifyDomains = `
        https://code.iconify.design
        https://api.iconify.design
        https://api.unisvg.com
        https://api.simplesvg.com
    `
        .replace(/\s{2,}/g, " ")
        .trim()

    const cspHeader = `
        default-src 'none';
        connect-src 'self' ${wildcardDomains} ${cybearlDomains} ${iconifyDomains};
        script-src 'strict-dynamic' 'nonce-${nonce}';
        style-src 'self' 'unsafe-inline' *.googleapis.com *.gstatic.com;
        font-src 'self' *.googleapis.com *.gstatic.com;
        img-src 'self' blob: data:;
        object-src 'none';
        base-uri 'self';
        form-action 'self';
        frame-src 'self' *.youtube.com;
        frame-ancestors 'self';
        manifest-src 'self';
        media-src 'self';
        worker-src 'self';
        upgrade-insecure-requests;
    `
        .replace(/\s{2,}/g, " ")
        .trim()

    return nodeEnv === "production" ? cspHeader : fullyPermissiveCspHeader
}

/**
 * Replays the proxy of the apps (celk, cybearl.com, waas-dashboard and 3d-sandbox redirecting the status
 * pages while enabled, yoratoni.com not doing so).
 * @param request The incoming request.
 * @param options The status, URL and environment of the app, and whether it redirects the status pages.
 * @returns The response of the app's proxy.
 */
function runReferenceProxy(request: NextRequest, options: ReferenceProxyOptions): NextResponse {
    const nonce = globalThis.crypto.randomUUID()
    const cspHeader = getReferenceCspHeader(nonce, options.appUrl, options.nodeEnv)

    request.headers.set("Content-Security-Policy", cspHeader)
    request.headers.set("x-nonce", nonce)

    let response: NextResponse<unknown>
    if (options.appStatus === "enabled") {
        const isStatusPath = request.nextUrl.pathname === "/coming-soon" || request.nextUrl.pathname === "/unavailable"
        if (options.redirectStatusPaths && isStatusPath) return NextResponse.redirect(new URL("/", request.url))

        response = NextResponse.next({ request: { headers: request.headers } })
    } else {
        switch (options.appStatus) {
            case "in-development":
                request.nextUrl.pathname = "/coming-soon"
                break
            case "in-maintenance":
            case "disabled":
                request.nextUrl.pathname = "/unavailable"
                break
        }

        response = NextResponse.rewrite(new URL(request.nextUrl), { request: { headers: request.headers } })
    }

    response.headers.set("Content-Security-Policy", cspHeader)
    response.headers.set("X-Content-Type-Options", "nosniff")
    response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload")

    return response
}

/**
 * Creates a request to the app.
 * @param path The path of the request, with its query string.
 * @returns The request.
 */
function createRequest(path: string): NextRequest {
    return new NextRequest(new URL(path, "https://app.example.com"), { headers: { accept: "text/html" } })
}

/**
 * Lists the headers of a response, sorted, to compare two responses.
 * @param response The response.
 * @returns The headers as name and value pairs.
 */
function getHeaders(response: Response): [string, string][] {
    return [...response.headers].sort(([a], [b]) => a.localeCompare(b))
}

/**
 * Makes `crypto.randomUUID` return the same nonce for every request.
 * @param nonce The nonce to return.
 */
function mockNonce(nonce: string) {
    vi.spyOn(globalThis.crypto, "randomUUID").mockReturnValue(
        nonce as `${string}-${string}-${string}-${string}-${string}`,
    )
}

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
})

describe("proxy", () => {
    describe("buildCspHeader", () => {
        test("It should build the policy of the apps in production", () => {
            const appUrls = ["https://celk.cybearl.com", "https://a.example.com,https://b.example.com"]

            for (const appUrl of appUrls) {
                expect(
                    buildCspHeader({
                        nonce: "abc",
                        isProduction: true,
                        appUrls: appUrl,
                    }),
                ).toBe(getReferenceCspHeader("abc", appUrl, "production"))
            }
        })

        test("It should return the fully permissive policy outside production", () => {
            expect(buildCspHeader({ nonce: "abc", isProduction: false })).toBe(fullyPermissiveCspHeader)
        })

        test("It should default to the environment of the process", () => {
            vi.stubEnv("NODE_ENV", "production")
            expect(buildCspHeader({ nonce: "abc" })).toContain("'nonce-abc'")

            vi.stubEnv("NODE_ENV", "development")
            expect(buildCspHeader({ nonce: "abc" })).toBe(fullyPermissiveCspHeader)
        })

        test("It should allow the subdomains of the app, trimming the URLs and skipping the empty ones", () => {
            const header = buildCspHeader({
                nonce: "abc",
                isProduction: true,
                appUrls: [" https://a.example.com ", "", "http://b.example.com"],
            })

            expect(header).toContain(
                "connect-src 'self' https://*.a.example.com https://*.b.example.com https://*.cybearl.com",
            )
        })

        test("It should allow no subdomain without app URLs", () => {
            expect(buildCspHeader({ nonce: "abc", isProduction: true })).toContain(
                "connect-src 'self' https://*.cybearl.com",
            )
        })

        test("It should add the extra sources after the defaults, without duplicates", () => {
            const header = buildCspHeader({
                nonce: "abc",
                isProduction: true,
                extraSources: {
                    "frame-src": ["https://player.vimeo.com", "'self'"],
                    "report-to": ["csp-endpoint"],
                },
            })

            expect(header).toContain("frame-src 'self' *.youtube.com https://player.vimeo.com;")
            expect(header.endsWith("upgrade-insecure-requests; report-to csp-endpoint;")).toBe(true)
        })
    })

    describe("createSecurityProxy", () => {
        test("It should reproduce the proxy of each app for every status", () => {
            // The five copies only differed in whether they redirected the status pages
            const apps = [
                { name: "celk", appUrl: "https://celk.example.com", redirectStatusPaths: true },
                { name: "cybearl.com", appUrl: "https://x.io,https://www.x.io", redirectStatusPaths: true },
                { name: "waas-dashboard", appUrl: "http://localhost:3000", redirectStatusPaths: true },
                { name: "3d-sandbox", appUrl: "https://3d.example.com", redirectStatusPaths: true },
                { name: "yoratoni.com", appUrl: "https://example.org", redirectStatusPaths: false },
            ]

            const statuses: CGASStatusString[] = ["enabled", "disabled", "in-maintenance", "in-development"]
            const paths = ["/", "/dashboard?tab=sites", "/coming-soon", "/unavailable"]

            mockNonce("6f1c3c39-3a40-4c59-a4a6-0d3b0e9a2f43")

            for (const app of apps) {
                for (const nodeEnv of ["production", "development"]) {
                    for (const appStatus of statuses) {
                        const proxy = createSecurityProxy({
                            appStatus,
                            csp: {
                                appUrls: app.appUrl,
                                isProduction: nodeEnv === "production",
                            },
                            redirectStatusPaths: app.redirectStatusPaths,
                        })

                        for (const path of paths) {
                            const expected = runReferenceProxy(createRequest(path), {
                                appStatus,
                                appUrl: app.appUrl,
                                nodeEnv,
                                redirectStatusPaths: app.redirectStatusPaths,
                            })

                            const actual = proxy(createRequest(path))
                            const context = `${app.name}, ${nodeEnv}, ${appStatus}, ${path}`

                            expect(actual.status, context).toBe(expected.status)

                            // The apps sent their redirect without the security headers
                            if (expected.status === 307) {
                                expect(actual.headers.get("Location"), context).toBe(expected.headers.get("Location"))
                            } else {
                                expect(getHeaders(actual), context).toEqual(getHeaders(expected))
                            }
                        }
                    }
                }
            }
        })

        test("It should pass the policy and its nonce to the page, and set the security headers", () => {
            mockNonce("6f1c3c39-3a40-4c59-a4a6-0d3b0e9a2f43")

            const proxy = createSecurityProxy({ appStatus: "enabled", csp: { isProduction: true } })
            const response = proxy(createRequest("/"))

            const cspHeader = response.headers.get("Content-Security-Policy")
            expect(cspHeader).toContain("'nonce-6f1c3c39-3a40-4c59-a4a6-0d3b0e9a2f43'")
            expect(response.headers.get("x-middleware-next")).toBe("1")
            expect(response.headers.get("x-middleware-request-x-nonce")).toBe("6f1c3c39-3a40-4c59-a4a6-0d3b0e9a2f43")
            expect(response.headers.get("x-middleware-request-content-security-policy")).toBe(cspHeader)
            expect(response.headers.get("x-middleware-request-accept")).toBe("text/html")
            expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff")
            expect(response.headers.get("Strict-Transport-Security")).toBe(
                "max-age=63072000; includeSubDomains; preload",
            )
        })

        test("It should use a new nonce for each request", () => {
            const proxy = createSecurityProxy({ appStatus: "enabled", csp: { isProduction: true } })

            expect(proxy(createRequest("/")).headers.get("x-middleware-request-x-nonce")).not.toBe(
                proxy(createRequest("/")).headers.get("x-middleware-request-x-nonce"),
            )
        })

        test("It should redirect a status page to the home page while enabled, with the security headers", () => {
            const proxy = createSecurityProxy({ appStatus: "enabled" })
            const response = proxy(createRequest("/unavailable?from=link"))

            expect(response.status).toBe(307)
            expect(response.headers.get("Location")).toBe("https://app.example.com/")
            expect(response.headers.get("Content-Security-Policy")).not.toBeNull()
            expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff")
        })

        test("It should rewrite every page to the status page, keeping the query string", () => {
            const cases: [CGASStatusString, string][] = [
                ["in-development", "/coming-soon"],
                ["in-maintenance", "/unavailable"],
                ["disabled", "/unavailable"],
            ]

            for (const [appStatus, statusPath] of cases) {
                const response = createSecurityProxy({ appStatus })(createRequest("/dashboard?tab=sites"))

                expect(response.headers.get("x-middleware-rewrite")).toBe(
                    `https://app.example.com${statusPath}?tab=sites`,
                )
            }
        })

        test("It should use custom status pages, and redirect them while enabled", () => {
            const options: Omit<SecurityProxyOptions, "appStatus"> = {
                statusPaths: { "in-maintenance": "/maintenance" },
            }

            const offlineResponse = createSecurityProxy({ ...options, appStatus: "in-maintenance" })(createRequest("/"))
            expect(offlineResponse.headers.get("x-middleware-rewrite")).toBe("https://app.example.com/maintenance")

            const onlineResponse = createSecurityProxy({ ...options, appStatus: "enabled" })(
                createRequest("/maintenance"),
            )
            expect(onlineResponse.status).toBe(307)
        })

        test("It should leave the path as it is for an unknown status", () => {
            const proxy = createSecurityProxy({ appStatus: "unknown" as CGASStatusString })

            expect(proxy(createRequest("/dashboard")).headers.get("x-middleware-rewrite")).toBe(
                "https://app.example.com/dashboard",
            )
        })

        test("It should merge the response headers over the defaults, null removing one", () => {
            const proxy = createSecurityProxy({
                appStatus: "enabled",
                headers: {
                    "Strict-Transport-Security": null,
                    "Referrer-Policy": "strict-origin-when-cross-origin",
                },
            })

            const response = proxy(createRequest("/"))
            expect(response.headers.get("Strict-Transport-Security")).toBeNull()
            expect(response.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin")
            expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff")
        })
    })
})
