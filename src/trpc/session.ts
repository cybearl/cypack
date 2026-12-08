import type { IncomingHttpHeaders } from "node:http"
import { convertNodeHeadersToWebHeaders } from "@/backend/headers"
import { type NextLoggerInstance, nextLogger } from "@/main/nextLogger"

/**
 * Loads the session of a request from its headers, e.g. `headers => auth.api.getSession({ headers })`.
 */
export type SessionGetter<S extends object> = (headers: Headers) => Promise<S | null | undefined>

/**
 * The minimal request context `withSession` reads, such as Next.js' `GetServerSidePropsContext`.
 */
export type SessionRequestContext = {
    /**
     * The incoming request, only its headers are read.
     */
    req: {
        /**
         * The headers of the request.
         */
        headers: IncomingHttpHeaders
    }
}

/**
 * The minimal options `createContext` reads, such as tRPC's `CreateNextContextOptions`.
 */
export type SessionContextOptions = SessionRequestContext & {
    /**
     * The outgoing response, passed through to the context.
     */
    res: unknown
}

/**
 * A context holding the session of a request along with the request and response it was created from.
 */
export type SessionContext<S extends object, O extends SessionContextOptions = SessionContextOptions> = {
    /**
     * The session of the request, `null` when signed out or when it couldn't be loaded.
     */
    session: S | null

    /**
     * The incoming request.
     */
    req: O["req"]

    /**
     * The outgoing response.
     */
    res: O["res"]
}

/**
 * The options of `createSessionHelpers`.
 */
export type SessionHelpersOptions<S extends object, E extends object> = {
    /**
     * Adds fields to every context built by `createContext`, e.g. the request's locale (optional).
     */
    extend?: (context: SessionContext<S>) => E | Promise<E>

    /**
     * The logger a session loading failure is reported to (optional, defaults to `nextLogger`).
     */
    logger?: Pick<NextLoggerInstance, "warn">
}

/**
 * The session helpers returned by `createSessionHelpers`.
 */
export type SessionHelpers<S extends object, E extends object> = {
    /**
     * Loads the session of a request from its Node.js headers, a failure being logged and resolving `null`.
     * @param headers The headers of the request.
     * @returns The session, `null` when signed out or when it couldn't be loaded.
     */
    loadSession: (headers: IncomingHttpHeaders) => Promise<S | null>

    /**
     * Wraps a handler (e.g. `getServerSideProps`) so that it receives the request's session as a second argument.
     * @param handler The handler, called with the request context and the session.
     * @returns The wrapped handler, which only takes the request context.
     */
    withSession: <C extends SessionRequestContext, R>(
        handler: (ctx: C, session: S | null) => R | Promise<R>,
    ) => (ctx: C) => Promise<R>

    /**
     * Creates the tRPC context of a request, extended by the `extend` option.
     * @param opts The request and response, such as tRPC's `CreateNextContextOptions`.
     * @param session The request's session when already loaded, e.g. by `withSession` (optional).
     * @returns The context.
     */
    createContext: <O extends SessionContextOptions>(opts: O, session?: S | null) => Promise<SessionContext<S, O> & E>
}

/**
 * Creates the helpers loading the session of a request, for pages (`withSession`), tRPC (`createContext`)
 * or anything else (`loadSession`), from the app's own session getter.
 * @param getSession Loads the session of a request from its headers.
 * @param options How the contexts are extended and failures reported (optional).
 * @returns The session helpers.
 */
export function createSessionHelpers<S extends object, E extends object = Record<never, never>>(
    getSession: SessionGetter<S>,
    options?: SessionHelpersOptions<S, E>,
): SessionHelpers<S, E> {
    const logger = options?.logger ?? nextLogger

    /**
     * Loads the session of a request from its Node.js headers, a failure being logged and resolving `null`.
     * @param headers The headers of the request.
     * @returns The session, `null` when signed out or when it couldn't be loaded.
     */
    async function loadSession(headers: IncomingHttpHeaders): Promise<S | null> {
        try {
            return (await getSession(convertNodeHeadersToWebHeaders(headers))) ?? null
        } catch (error) {
            logger.warn("Failed to load session on server-side", { data: error })
            return null
        }
    }

    /**
     * Wraps a handler so that it receives the request's session as a second argument.
     * @param handler The handler, called with the request context and the session.
     * @returns The wrapped handler, which only takes the request context.
     */
    function withSession<C extends SessionRequestContext, R>(
        handler: (ctx: C, session: S | null) => R | Promise<R>,
    ): (ctx: C) => Promise<R> {
        return async ctx => handler(ctx, await loadSession(ctx.req.headers))
    }

    /**
     * Creates the tRPC context of a request, extended by the `extend` option.
     * @param opts The request and response.
     * @param session The request's session when already loaded (optional).
     * @returns The context.
     */
    async function createContext<O extends SessionContextOptions>(
        opts: O,
        session?: S | null,
    ): Promise<SessionContext<S, O> & E> {
        const context: SessionContext<S, O> = {
            session: session === undefined ? await loadSession(opts.req.headers) : session,
            req: opts.req,
            res: opts.res,
        }

        const extension = options?.extend ? await options.extend(context) : ({} as E)

        return {
            ...extension,
            ...context,
        }
    }

    return {
        loadSession,
        withSession,
        createContext,
    }
}
