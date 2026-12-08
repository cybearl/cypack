import { NonceProvider, type NonceProviderProps, useNonce } from "@/next/client/nonce"
import useGoBack, { type UseGoBackOptions, type UseGoBackResult } from "@/next/client/useGoBack"
import useTabs, { type UseTabsOptions, type UseTabsResult } from "@/next/client/useTabs"

export type {
    // Nonce
    NonceProviderProps,
    // Navigation
    UseGoBackOptions,
    UseGoBackResult,
    // Tabs
    UseTabsOptions,
    UseTabsResult,
}
export {
    // Nonce
    NonceProvider,
    // Navigation
    useGoBack,
    useNonce,
    // Tabs
    useTabs,
}
