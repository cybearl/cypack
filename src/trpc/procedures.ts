import { TRPCError, type TRPCRootObject, type TRPCRuntimeConfigOptions } from "@trpc/server"

/**
 * The minimal session shape the auth procedures read, any richer session (e.g. Better Auth's) fits it.
 */
export type AuthSession = {
    /**
     * The signed-in user.
     */
    user: {
        /**
         * The ID of the user.
         */
        id: string

        /**
         * Whether the user's account is locked, a missing value meaning unlocked.
         */
        isLocked?: boolean | null
    }

    /**
     * Whether the user is an administrator, as computed when the session is loaded (optional).
     */
    isAdmin?: boolean | null
}

/**
 * The minimal tRPC context the auth procedures read.
 */
export type AuthContext = {
    /**
     * The session of the request, `null` when signed out.
     */
    session: AuthSession | null
}

/**
 * A context whose session is known to be set, as seen by the procedures requiring a signed-in user.
 */
export type AuthedContext<TContext extends AuthContext> = {
    [K in keyof TContext]: K extends "session" ? NonNullable<TContext[K]> : TContext[K]
}

/**
 * The key of each error thrown by the auth procedures.
 */
export type AuthErrorKey = "unauthorized" | "accountLocked" | "forbidden"

/**
 * The messages of the errors thrown by the auth procedures, fixed or computed from the context (e.g. translated).
 */
export type AuthMessages<TContext extends AuthContext> =
    | Partial<Record<AuthErrorKey, string>>
    | ((ctx: TContext, key: AuthErrorKey) => string)

/**
 * The options of `createAuthProcedures`.
 */
export type AuthProceduresOptions<TContext extends AuthContext> = {
    /**
     * The messages of the errors, missing fixed messages falling back to the defaults (optional).
     */
    messages?: AuthMessages<TContext>

    /**
     * Tells whether the signed-in user is an administrator (optional, defaults to reading `ctx.session.isAdmin`).
     */
    isAdmin?: (ctx: AuthedContext<TContext>) => boolean | Promise<boolean>
}

/**
 * The types of a tRPC root (its context, meta, error shape and transformer).
 */
type RootTypes<
    TContext extends AuthContext,
    TMeta extends object,
    TOptions extends TRPCRuntimeConfigOptions<TContext, TMeta>,
> = TRPCRootObject<TContext, TMeta, TOptions>["_config"]["$types"]

/**
 * A procedure builder of the app's tRPC root whose context's session is known to be set, expressed through
 * the root's own procedure type so that it follows the installed tRPC version.
 */
export type AuthedProcedure<
    TContext extends AuthContext,
    TMeta extends object,
    TOptions extends TRPCRuntimeConfigOptions<TContext, TMeta>,
> = TRPCRootObject<
    AuthedContext<TContext>,
    TMeta,
    TRPCRuntimeConfigOptions<AuthedContext<TContext>, TMeta>,
    {
        ctx: AuthedContext<TContext>
        meta: TMeta
        errorShape: RootTypes<TContext, TMeta, TOptions>["errorShape"]
        transformer: RootTypes<TContext, TMeta, TOptions>["transformer"]
    }
>["procedure"]

/**
 * The procedures returned by `createAuthProcedures`.
 */
export type AuthProcedures<
    TContext extends AuthContext,
    TMeta extends object,
    TOptions extends TRPCRuntimeConfigOptions<TContext, TMeta>,
> = {
    /**
     * The base procedure, open to anyone.
     */
    publicProcedure: TRPCRootObject<TContext, TMeta, TOptions>["procedure"]

    /**
     * Requires a signed-in user, throws `UNAUTHORIZED` otherwise.
     */
    protectedProcedure: AuthedProcedure<TContext, TMeta, TOptions>

    /**
     * Requires a signed-in user whose account isn't locked, throws `FORBIDDEN` otherwise.
     */
    unlockedProcedure: AuthedProcedure<TContext, TMeta, TOptions>

    /**
     * Requires a signed-in administrator whose account isn't locked, throws `FORBIDDEN` otherwise.
     */
    adminProcedure: AuthedProcedure<TContext, TMeta, TOptions>
}

/**
 * The options a middleware is called with, as far as the auth procedures read them.
 */
type AuthMiddlewareOptions = {
    /**
     * The context of the call.
     */
    ctx: AuthContext

    /**
     * Runs the next middleware, or the resolver.
     */
    next: () => Promise<unknown>
}

/**
 * A procedure builder, as far as the auth procedures use it (their types come from `AuthedProcedure`).
 */
type AuthProcedureBuilder = {
    /**
     * Adds a middleware to the procedure.
     */
    use: (middleware: (opts: AuthMiddlewareOptions) => Promise<unknown>) => AuthProcedureBuilder
}

/**
 * The default messages of the errors thrown by the auth procedures.
 */
const DEFAULT_AUTH_MESSAGES: Record<AuthErrorKey, string> = {
    unauthorized: "You must be signed in.",
    accountLocked: "Your account is locked.",
    forbidden: "You are not allowed to do this.",
}

/**
 * Creates the auth procedures of an app from its own tRPC root, `protectedProcedure` requiring a session,
 * `unlockedProcedure` an unlocked account on top of it and `adminProcedure` an administrator on top of that.
 * @param t The app's tRPC root, as returned by `initTRPC.context<Context>().create()`.
 * @param options The messages of the errors and how administrators are told apart (optional).
 * @returns The public, protected, unlocked and admin procedures.
 */
export function createAuthProcedures<
    TContext extends AuthContext,
    TMeta extends object,
    TOptions extends TRPCRuntimeConfigOptions<TContext, TMeta>,
>(
    t: TRPCRootObject<TContext, TMeta, TOptions>,
    options?: AuthProceduresOptions<TContext>,
): AuthProcedures<TContext, TMeta, TOptions> {
    /**
     * Resolves the message of an error.
     * @param ctx The context of the call.
     * @param key The key of the error.
     * @returns The message.
     */
    function getMessage(ctx: AuthContext, key: AuthErrorKey): string {
        if (typeof options?.messages === "function") return options.messages(ctx as TContext, key)
        return options?.messages?.[key] ?? DEFAULT_AUTH_MESSAGES[key]
    }

    /**
     * Tells whether the signed-in user is an administrator.
     * @param ctx The context of the call, with a session.
     * @returns Whether the user is an administrator.
     */
    async function isAdmin(ctx: AuthContext): Promise<boolean> {
        if (options?.isAdmin) return options.isAdmin(ctx as AuthedContext<TContext>)
        return ctx.session?.isAdmin === true
    }

    // The middlewares only read the context, the procedures' types are computed by "AuthedProcedure"
    const procedure = t.procedure as unknown as AuthProcedureBuilder

    const protectedProcedure = procedure.use(async opts => {
        if (!opts.ctx.session) {
            throw new TRPCError({ code: "UNAUTHORIZED", message: getMessage(opts.ctx, "unauthorized") })
        }

        return opts.next()
    })

    const unlockedProcedure = protectedProcedure.use(async opts => {
        if (opts.ctx.session?.user.isLocked) {
            throw new TRPCError({ code: "FORBIDDEN", message: getMessage(opts.ctx, "accountLocked") })
        }

        return opts.next()
    })

    const adminProcedure = unlockedProcedure.use(async opts => {
        if (!(await isAdmin(opts.ctx))) {
            throw new TRPCError({ code: "FORBIDDEN", message: getMessage(opts.ctx, "forbidden") })
        }

        return opts.next()
    })

    return {
        publicProcedure: t.procedure,
        protectedProcedure: protectedProcedure as unknown as AuthedProcedure<TContext, TMeta, TOptions>,
        unlockedProcedure: unlockedProcedure as unknown as AuthedProcedure<TContext, TMeta, TOptions>,
        adminProcedure: adminProcedure as unknown as AuthedProcedure<TContext, TMeta, TOptions>,
    }
}
