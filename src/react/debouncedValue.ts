import { useEffect, useState } from "react"

/**
 * Returns a copy of a value that only catches up once it stopped changing for `delay` milliseconds,
 * so the work depending on it can skip the intermediate values (e.g. a search query being typed).
 * @param value The value to debounce, a function being stored as is.
 * @param delay How long the value must stay the same before the copy catches up, in milliseconds.
 * @returns The debounced value, starting as the first value passed.
 */
export function useDebouncedValue<T>(value: T, delay: number): T {
    // Wrapped in functions so that React doesn't call a function value as an initializer or an updater
    const [debouncedValue, setDebouncedValue] = useState<T>(() => value)

    useEffect(() => {
        const timeoutId = setTimeout(() => setDebouncedValue(() => value), delay)

        return () => clearTimeout(timeoutId)
    }, [value, delay])

    return debouncedValue
}
