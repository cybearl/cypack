import { stringify } from "@/main/json"

/**
 * A set of colored Next.js-compatible ANSI indicators for console log messages.
 */
export const NEXT_LOG_INDICATORS = {
    success: "\x1b[32m ✓ \x1b[0m",
    warning: "\x1b[35m ⚠ \x1b[0m",
    error: "\x1b[31m ✗ \x1b[0m",
    info: "\x1b[33m ○ \x1b[0m",
    debug: "\x1b[34m ▷ \x1b[0m",
}

/**
 * Options accepted by each log method.
 */
export type NextLoggerOptions = {
    /**
     * Overrides the logger's default prefix for this call.
     */
    prefix?: string

    /**
     * Additional data to log alongside the message (e.g., an Error object).
     */
    data?: unknown
}

/**
 * A logger instance returned by `createNextLogger` or `withPrefix`.
 */
export type NextLoggerInstance = {
    /**
     * Logs a success message.
     * @param message The message to log.
     * @param options The logging options (optional).
     */
    success: (message: string, options?: NextLoggerOptions) => void

    /**
     * Logs a warning message.
     * @param message The message to log.
     * @param options The logging options (optional).
     */
    warn: (message: string, options?: NextLoggerOptions) => void

    /**
     * Logs an error message.
     * @param message The message to log.
     * @param options The logging options (optional).
     */
    error: (message: string, options?: NextLoggerOptions) => void

    /**
     * Logs an info message.
     * @param message The message to log.
     * @param options The logging options (optional).
     */
    info: (message: string, options?: NextLoggerOptions) => void

    /**
     * Logs a debug message.
     * @param message The message to log.
     * @param options The logging options (optional).
     */
    debug: (message: string, options?: NextLoggerOptions) => void

    /**
     * Returns a new logger instance with the given prefix fixed as its default.
     * @param prefix The prefix to use for the new logger instance.
     * @param prefixColumnWidth Total character width reserved for the `[prefix]` block, used to align
     * messages across loggers with different prefix lengths (optional, inherits from the parent logger).
     * @returns A new logger instance with the specified prefix.
     */
    withPrefix: (prefix: string, prefixColumnWidth?: number) => NextLoggerInstance
}

/**
 * Stringifies a value for a log, with its errors serialized when possible.
 * @param value The value to stringify.
 * @returns The stringified value.
 */
function stringifyForLog(value: unknown): string {
    try {
        return stringify(value, 2, { serializeErrors: true })
    } catch {
        // Errors whose causes loop back on each other form a circular structure once serialized
        return stringify(value, 2)
    }
}

/**
 * Formats an error as readable text for a log: its stack trace, its own enumerable properties
 * (such as Node's `code`), then its chain of causes.
 * @param error The error to format.
 * @param seen The errors already formatted, to stop on circular causes (optional).
 * @returns The formatted error.
 */
function formatErrorForLog(error: Error, seen: Set<Error> = new Set()): string {
    seen.add(error)

    // V8 stack traces start with "Name: message", other engines only list the frames
    const header = String(error)
    let text = error.stack?.includes(header) ? error.stack : [header, error.stack].filter(Boolean).join("\n")

    // These are already printed above, but turn enumerable once assigned (e.g. "this.name = ..." in a subclass)
    const { name: _name, message: _message, stack: _stack, cause: _cause, ...properties } = { ...error }
    if (Object.keys(properties).length > 0) text += `\n${stringifyForLog(properties)}`

    if (error.cause !== undefined) {
        let causeText: string

        if (error.cause instanceof Error) {
            causeText = seen.has(error.cause) ? "[Circular]" : formatErrorForLog(error.cause, seen)
        } else {
            causeText = stringifyForLog(error.cause)
        }

        text += `\nCaused by: ${causeText}`
    }

    return text
}

/**
 * Formats the data attached to a log, an error as its readable stack trace,
 * anything else as indented JSON (with any nested error serialized too).
 * @param data The data to format.
 * @returns The formatted data.
 */
function formatLogData(data: unknown): string {
    if (data instanceof Error) return formatErrorForLog(data)
    return stringifyForLog(data)
}

/**
 * Creates an isomorphic Next.js-compatible logger that works in both browser and Node.js environments.
 * ANSI indicators are automatically hidden in browser environments.
 * @param defaultPrefix An optional prefix prepended to all messages as `[prefix]`.
 * @param prefixColumnWidth Total character width reserved for the `[prefix]` block (brackets included),
 * used to align messages across loggers with different prefix lengths (optional, defaults to 10).
 * @returns A new logger instance.
 */
export function createNextLogger(defaultPrefix?: string, prefixColumnWidth = 10): NextLoggerInstance {
    /**
     * Formats and emits a log message through the given console function.
     * @param indicator The level indicator to display.
     * @param fn The console function used to output the message.
     * @param message The message to log.
     * @param options The logging options (optional).
     */
    function emit(indicator: string, fn: (...args: unknown[]) => void, message: string, options?: NextLoggerOptions) {
        const isClient = typeof window !== "undefined"

        let paddedPrefix = ""

        const prefix = options?.prefix ?? defaultPrefix
        const paddingLength = Math.max(prefixColumnWidth - (prefix?.length ?? 0) - 2, 1)
        if (prefix) paddedPrefix = `[${prefix}]${isClient ? " " : " ".repeat(paddingLength)}`

        const formattedLog = `${isClient ? "" : indicator}${paddedPrefix}${message}`

        if (options?.data === undefined) {
            fn(formattedLog)
        } else {
            const dataString = formatLogData(options.data)
                .split("\n")
                .map(line => (isClient ? line : `   ${line}`))
                .join("\n")

            fn(`${formattedLog}:`, `\n${dataString}`)
        }
    }

    return {
        success: (message, options) => emit(NEXT_LOG_INDICATORS.success, console.log, message, options),
        warn: (message, options) => emit(NEXT_LOG_INDICATORS.warning, console.warn, message, options),
        error: (message, options) => emit(NEXT_LOG_INDICATORS.error, console.error, message, options),
        info: (message, options) => emit(NEXT_LOG_INDICATORS.info, console.log, message, options),
        debug: (message, options) => emit(NEXT_LOG_INDICATORS.debug, console.debug, message, options),
        withPrefix: (prefix, width) => createNextLogger(prefix, width ?? prefixColumnWidth),
    }
}

/**
 * A thin isomorphic Next.js-compatible logger instance usable in both browser and Node.js environments.
 */
export const nextLogger = createNextLogger()

/**
 * Generates a short logger prefix from a UUID, optionally scoped by a label.
 * @param uuid The UUID to derive the prefix from.
 * @param prefix An optional label to prepend (e.g., "worker" -> "worker-a1b").
 * @returns A short prefix string like "a1b" or "worker-a1b".
 */
export function generateNextLoggerPrefix(uuid: string, prefix?: string): string {
    return `${prefix ? `${prefix}-` : ""}${uuid.replaceAll("-", "").slice(0, 3)}`
}
