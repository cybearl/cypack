import { createContext, createElement, type ReactElement, type ReactNode, useContext, useState } from "react"

/**
 * The nonce of the page, allowing its inline scripts and styles under the Content Security Policy.
 */
const NonceContext = createContext<string | undefined>(undefined)

/**
 * The props of `NonceProvider`.
 */
export type NonceProviderProps = {
    /**
     * The nonce of the page (e.g. read with `getNonce` in `getInitialProps`), `undefined` on the client
     * after a client-side navigation, in which case the last nonce received is kept.
     */
    nonce: string | undefined

    /**
     * The elements that can read the nonce through `useNonce` (optional).
     */
    children?: ReactNode
}

/**
 * Provides the nonce of the page to `useNonce`, keeping the one the page was served with once the
 * nonce is gone from the props, as the policy of a document never changes after it loaded.
 * @param props The nonce and the elements that can read it.
 * @returns The provider element.
 */
export function NonceProvider(props: NonceProviderProps): ReactElement {
    const [lastNonce, setLastNonce] = useState(props.nonce)

    // Remembers a new nonce, "getInitialProps" has no request to read it from during a client-side navigation
    if (props.nonce !== undefined && props.nonce !== lastNonce) setLastNonce(props.nonce)

    return createElement(NonceContext, { value: props.nonce ?? lastNonce }, props.children)
}

/**
 * Reads the nonce of the page provided by `NonceProvider`, to pass to inline scripts and styles.
 * @returns The nonce, or `undefined` outside a `NonceProvider` or when the page was served without one.
 */
export function useNonce(): string | undefined {
    return useContext(NonceContext)
}
