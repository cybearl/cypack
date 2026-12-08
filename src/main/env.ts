import { nextLogger } from "@/main/nextLogger"

/**
 * The default prefix of the public environment variables, the only ones sent to the browser.
 */
const DEFAULT_PUBLIC_ENV_PREFIX = "NEXT_PUBLIC_"

/**
 * The default name of the window global holding the public environment variables sent to the browser.
 */
export const DEFAULT_PUBLIC_ENV_GLOBAL_NAME = "__PUBLIC_ENV__"

/**
 * The options of `getRuntimeEnv`.
 */
export type RuntimeEnvOptions = {
    /**
     * The name of the window global the browser reads the values from (optional, defaults to "__PUBLIC_ENV__").
     */
    globalName?: string
}

/**
 * The options of `getPublicRuntimeEnv`.
 */
export type PublicRuntimeEnvOptions = RuntimeEnvOptions & {
    /**
     * The prefix a variable needs to be collected, which can't be empty (optional, defaults to "NEXT_PUBLIC_").
     */
    prefix?: string
}

/**
 * Reads an environment variable at runtime instead of letting the bundler inline it at build time:
 * from "process.env" on the server, from the window global sent by the server in the browser.
 * @param name The name of the environment variable, a parameter so that the bundler can't inline it.
 * @param options Where the browser reads the values from (optional).
 * @returns The value of the environment variable, `undefined` if not set.
 */
export function getRuntimeEnv(name: string, options?: RuntimeEnvOptions): string | undefined {
    if (typeof window !== "undefined") {
        const globalName = options?.globalName ?? DEFAULT_PUBLIC_ENV_GLOBAL_NAME
        const publicEnv = (window as unknown as Record<string, unknown>)[globalName]
        if (typeof publicEnv !== "object" || publicEnv === null || !Object.hasOwn(publicEnv, name)) return undefined

        const value = (publicEnv as Record<string, unknown>)[name]
        return typeof value === "string" ? value : undefined
    }

    if (typeof process === "undefined") return undefined
    return process.env[name]
}

/**
 * Collects the values of the public environment variables, to be sent to the browser, the names
 * without the public prefix being left out so that a private variable can never be sent.
 * @param names The names of the environment variables to collect (e.g. the `public` names of `RequiredEnvVars`).
 * @param options The public prefix, and where the browser reads the values from (optional).
 * @returns The values of the public environment variables that are set, by name.
 */
export function getPublicRuntimeEnv(
    names: readonly string[],
    options?: PublicRuntimeEnvOptions,
): Record<string, string> {
    const prefix = options?.prefix ?? DEFAULT_PUBLIC_ENV_PREFIX
    if (prefix === "") throw new Error("The public environment variable prefix can't be empty.")

    const publicEnv: Record<string, string> = {}

    for (const name of names) {
        if (!name.startsWith(prefix)) continue

        const value = getRuntimeEnv(name, options)
        if (value !== undefined) publicEnv[name] = value
    }

    return publicEnv
}

/**
 * The shape of the required environment variables config, split by visibility scope.
 */
export type RequiredEnvVars = {
    /**
     * Variable names that must be present in both server and client environments.
     */
    public: string[]

    /**
     * Variable names that must be present on the server but must NOT be exposed to the client.
     */
    private: string[]
}

/**
 * Checks for required environment variables and warns or throws if any are missing
 * or if private variables are leaking into the client bundle.
 * @param requiredVars The required variable names split into `public` and `private`.
 * @param runtimeValues A flat map of the variable names to their runtime values, it must inline
 * `process.env.X` calls directly as dynamic key access (`process.env[name]`) is
 * dead-code eliminated by most bundlers and will not work.
 */
export function checkEnvironmentVariables(
    requiredVars: RequiredEnvVars,
    runtimeValues: Record<string, string | undefined>,
): void {
    if (requiredVars.public.length === 0 && requiredVars.private.length === 0) return

    // "typeof window" returns "undefined" on the server and "object" on the client
    const environment = typeof window === "undefined" ? "server" : "client"

    // Determine which environment variables to check based on the current environment
    const toCheck = environment === "server" ? requiredVars.private : requiredVars.public
    const missingVars = toCheck.filter(name => runtimeValues[name] === undefined)

    if (missingVars.length > 0) {
        const message = `Missing required environment variables: ${missingVars.join(", ")}`

        if (process.env.NODE_ENV === "production") nextLogger.error(message)
        else throw new Error(message)
    } else {
        nextLogger.success(`All required environment variables are set for the '${environment}' environment.`)
    }

    if (environment === "client") {
        const leakedVars = requiredVars.private.filter(name => runtimeValues[name] !== undefined)

        if (leakedVars.length > 0) {
            const message = `Private environment variables exposed to the client: ${leakedVars.join(", ")}`

            if (process.env.NODE_ENV === "production") nextLogger.error(message)
            else throw new Error(message)
        }
    }
}
