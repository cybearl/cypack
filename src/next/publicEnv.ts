import { createElement, type ReactElement } from "react"
import { DEFAULT_PUBLIC_ENV_GLOBAL_NAME, getPublicRuntimeEnv, type PublicRuntimeEnvOptions } from "@/main/env"

/**
 * The props of `PublicEnvScript`.
 */
export type PublicEnvScriptProps = PublicRuntimeEnvOptions & {
    /**
     * The names of the environment variables to send, those without the public prefix being left out.
     */
    names: readonly string[]

    /**
     * The nonce allowing the inline script under a Content Security Policy (optional).
     */
    nonce?: string
}

/**
 * Serializes a value as JSON that is safe to inline in a script element: "<" is escaped so that no value
 * can close the element early, along with U+2028 and U+2029 which older engines reject in strings.
 * @param value The value to serialize.
 * @returns The JSON literal.
 */
function serializeForInlineScript(value: unknown): string {
    return JSON.stringify(value).replace(
        /[<\u2028\u2029]/g,
        char => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
    )
}

/**
 * Renders the inline script sending the public environment variables to the browser, as a window global
 * that `getRuntimeEnv` reads, so one build can serve several environments.
 * @param props The names of the variables to send, the script's nonce, the public prefix and the global's name.
 * @returns The script element.
 */
export default function PublicEnvScript(props: PublicEnvScriptProps): ReactElement {
    const globalName = serializeForInlineScript(props.globalName ?? DEFAULT_PUBLIC_ENV_GLOBAL_NAME)
    const publicEnv = serializeForInlineScript(getPublicRuntimeEnv(props.names, props))

    return createElement("script", {
        nonce: props.nonce,
        // biome-ignore lint/security/noDangerouslySetInnerHtml: Only prefixed values, serialized and escaped
        dangerouslySetInnerHTML: { __html: `window[${globalName}]=${publicEnv}` },
    })
}
