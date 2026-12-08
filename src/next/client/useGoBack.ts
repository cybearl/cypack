import { useRouter } from "next/router.js"
import { useCallback, useEffect, useState } from "react"

/**
 * The options of `useGoBack`.
 */
export type UseGoBackOptions = {
    /**
     * The path to go to when there is no previous page, or when going back didn't leave the page
     * (optional, defaults to "/").
     */
    fallbackPath?: string

    /**
     * How long to wait for going back to leave the page, in milliseconds, before going to the fallback path
     * (optional, defaults to 512).
     */
    timeout?: number
}

/**
 * The result of `useGoBack`.
 */
export type UseGoBackResult = {
    /**
     * Goes back to the previous page, or to the fallback path when there is none, ignoring the calls
     * made while a previous one is still pending.
     */
    handleGoBack: () => void
}

/**
 * Goes back to the previous page with the Pages Router, falling back to a path when the history is empty
 * or when going back didn't leave the page in time (e.g. the previous entry is on another site).
 * @param options The fallback path and the time to wait for going back to leave the page.
 * @returns An object holding the `handleGoBack` callback.
 */
export default function useGoBack(options?: UseGoBackOptions): UseGoBackResult {
    const router = useRouter()

    const fallbackPath = options?.fallbackPath ?? "/"
    const timeout = options?.timeout ?? 512

    // The path the page was on when going back, set while waiting for the router to leave it
    const [pendingPath, setPendingPath] = useState<string | null>(null)

    /**
     * Goes back, or to the fallback path when there is no previous page.
     */
    const handleGoBack = useCallback(() => {
        if (pendingPath !== null) return

        if (window.history.length > 1) router.back()
        else router.push(fallbackPath)

        setPendingPath(router.asPath)
    }, [pendingPath, router, fallbackPath])

    // The router changes on each navigation, which re-runs this effect, so the timeout always checks
    // the current path
    useEffect(() => {
        if (pendingPath === null) return

        const timeoutId = setTimeout(() => {
            if (router.asPath === pendingPath) router.push(fallbackPath)
            setPendingPath(null)
        }, timeout)

        return () => clearTimeout(timeoutId)
    }, [pendingPath, router, fallbackPath, timeout])

    return { handleGoBack }
}
