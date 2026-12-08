/**
 * The options for the `stringify` function.
 */
export type StringifyOptions = {
    /**
     * Whether to serialize `Error` instances into their name, message, stack, cause and own properties
     * instead of `{}` (optional, defaults to `false`, as stack traces belong in logs, not in responses).
     */
    serializeErrors?: boolean
}

/**
 * Format a JSON object with indentation.
 * @param str The JSON string to format.
 * @returns The formatted JSON string.
 */
export function formatJson(str: string): string {
    return JSON.stringify(JSON.parse(str), null, 4)
}

/**
 * Converts an `Error` into a plain object, as its `name`, `message`, `stack` and `cause` are not
 * enumerable, `JSON.stringify` would otherwise turn it into `{}`.
 * @param error The error to convert.
 * @returns The plain object holding the error's details.
 */
function serializeError(error: Error): Record<string, unknown> {
    // Own enumerable properties, such as Node's "code" or "errno"
    const { name: _name, message: _message, stack: _stack, cause: _cause, ...properties } = { ...error }

    const serialized: Record<string, unknown> = {
        name: error.name,
        message: error.message,
        ...properties,
        stack: error.stack,
    }

    if (error.cause !== undefined) serialized.cause = error.cause

    return serialized
}

/**
 * Stringify a JSON object with support for `BigInt` and functions, and optionally for `Error` instances.
 * @param object The object to stringify.
 * @param indent The number of spaces to indent (optional, defaults to 4).
 * @param options The stringification options (optional).
 * @returns The stringified JSON object.
 */
export function stringify(object: unknown, indent = 4, options?: StringifyOptions): string {
    // Each error always serializes into the same object, so that errors whose causes loop back
    // on each other are still detected by "JSON.stringify" as a circular structure
    const serializedErrors = options?.serializeErrors ? new WeakMap<Error, Record<string, unknown>>() : null

    return JSON.stringify(
        object,
        (_, value) => {
            if (typeof value === "function") return value.toString()
            if (typeof value === "bigint") return value.toString()

            if (serializedErrors && value instanceof Error) {
                let serialized = serializedErrors.get(value)

                if (!serialized) {
                    serialized = serializeError(value)
                    serializedErrors.set(value, serialized)
                }

                return serialized
            }

            return value
        },
        indent,
    )
}
