import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, test, vi } from "vitest"
import { getRuntimeEnv } from "@/main/env"
import PublicEnvScript, { type PublicEnvScriptProps } from "@/next/publicEnv"

/**
 * Renders the script element to HTML, as the server sends it.
 * @param props The props of the script.
 * @returns The HTML of the script element.
 */
function renderScript(props: PublicEnvScriptProps): string {
    return renderToStaticMarkup(PublicEnvScript(props))
}

/**
 * Gets the inline code of the rendered script element.
 * @param props The props of the script.
 * @returns The code of the script.
 */
function getScriptCode(props: PublicEnvScriptProps): string {
    const element = PublicEnvScript(props) as { props: { dangerouslySetInnerHTML: { __html: string } } }
    return element.props.dangerouslySetInnerHTML.__html
}

afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
})

describe("publicEnv", () => {
    describe("PublicEnvScript", () => {
        test("It should render an inline script setting the window global, with its nonce", () => {
            vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.com")

            expect(
                renderScript({
                    names: ["NEXT_PUBLIC_APP_URL"],
                    nonce: "abc123",
                }),
            ).toBe(
                '<script nonce="abc123">window["__PUBLIC_ENV__"]={"NEXT_PUBLIC_APP_URL":"https://app.example.com"}</script>',
            )
        })

        test("It should leave out the variables without the public prefix", () => {
            vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.com")
            vi.stubEnv("DATABASE_URL", "postgres://secret")

            const code = getScriptCode({ names: ["NEXT_PUBLIC_APP_URL", "DATABASE_URL", "NODE_ENV"] })

            expect(code).toContain("NEXT_PUBLIC_APP_URL")
            expect(code).not.toContain("DATABASE_URL")
            expect(code).not.toContain("secret")
            expect(code).not.toContain("NODE_ENV")
        })

        test("It should escape the characters that could break out of the script element", () => {
            vi.stubEnv("NEXT_PUBLIC_EVIL", "</script><script>alert(1)</script><!--\u2028\u2029")

            const html = renderScript({ names: ["NEXT_PUBLIC_EVIL"] })

            expect(html.match(/<\/script>/g)).toHaveLength(1)
            expect(html).not.toContain("<!--")
            expect(html).not.toContain("\u2028")
            expect(html).not.toContain("\u2029")
            expect(html).toContain("\\u003c/script>")
            expect(html).toContain("\\u2028\\u2029")
        })

        test("It should use a custom prefix and global name", () => {
            vi.stubEnv("PUBLIC_APP_URL", "https://app.example.com")
            vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://other.example.com")

            expect(
                getScriptCode({
                    names: ["PUBLIC_APP_URL", "NEXT_PUBLIC_APP_URL"],
                    prefix: "PUBLIC_",
                    globalName: "__APP_ENV__",
                }),
            ).toBe('window["__APP_ENV__"]={"PUBLIC_APP_URL":"https://app.example.com"}')
        })

        test("It should escape the global name too", () => {
            expect(getScriptCode({ names: [], globalName: "</script>" })).toBe('window["\\u003c/script>"]={}')
        })

        test("It should send values that getRuntimeEnv reads back in the browser, special characters included", () => {
            const value = "a\"b'c</script>\u2028d\\e"
            vi.stubEnv("NEXT_PUBLIC_VALUE", value)

            const code = getScriptCode({ names: ["NEXT_PUBLIC_VALUE"] })
            const browserWindow: Record<string, unknown> = {}
            new Function("window", code)(browserWindow)
            vi.stubGlobal("window", browserWindow)

            expect(getRuntimeEnv("NEXT_PUBLIC_VALUE")).toBe(value)
        })
    })
})
