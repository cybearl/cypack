import { initTRPC, TRPCError } from "@trpc/server"
import { describe, expect, expectTypeOf, test, vi } from "vitest"
import { type AuthProceduresOptions, createAuthProcedures } from "@/trpc/procedures"

type Session = {
    user: {
        id: string
        email: string
        isLocked: boolean
    }
    roles: string[]
    isAdmin: boolean
}

type Context = {
    session: Session | null
    locale: string
}

/**
 * Creates a session, unlocked and without the admin role unless overridden.
 * @param overrides The fields to override (optional).
 * @returns The session.
 */
function createSession(overrides?: { isLocked?: boolean; isAdmin?: boolean; roles?: string[] }): Session {
    return {
        user: {
            id: "user-1",
            email: "user@cybearl.com",
            isLocked: overrides?.isLocked ?? false,
        },
        roles: overrides?.roles ?? [],
        isAdmin: overrides?.isAdmin ?? false,
    }
}

/**
 * Creates a context in English.
 * @param session The session of the context.
 * @returns The context.
 */
function createContext(session: Session | null): Context {
    return {
        session,
        locale: "en",
    }
}

/**
 * Creates a router with one query per auth procedure, each returning the ID of the user it ran for.
 * @param options The options of the auth procedures (optional).
 * @returns A caller factory for the router.
 */
function createAuthCallerFactory(options?: AuthProceduresOptions<Context>) {
    const t = initTRPC.context<Context>().create()
    const procedures = createAuthProcedures(t, options)

    const router = t.router({
        public: procedures.publicProcedure.query(opts => opts.ctx.session?.user.id ?? null),
        protected: procedures.protectedProcedure.query(opts => opts.ctx.session.user.id),
        unlocked: procedures.unlockedProcedure.query(opts => opts.ctx.session.user.id),
        admin: procedures.adminProcedure.query(opts => opts.ctx.session.user.id),
    })

    return t.createCallerFactory(router)
}

describe("procedures", () => {
    describe("createAuthProcedures", () => {
        test("It should let anyone call the public procedure", async () => {
            const createCaller = createAuthCallerFactory()

            expect(await createCaller(createContext(null)).public()).toBeNull()
            expect(await createCaller(createContext(createSession())).public()).toBe("user-1")
        })

        test("It should reject a protected call without a session as UNAUTHORIZED", async () => {
            const caller = createAuthCallerFactory()(createContext(null))

            const error = await caller.protected().catch(error => error)

            expect(error).toBeInstanceOf(TRPCError)
            expect(error).toMatchObject({
                code: "UNAUTHORIZED",
                message: "You must be signed in.",
            })
        })

        test("It should let a protected call through with a session, even a locked one", async () => {
            const createCaller = createAuthCallerFactory()

            expect(await createCaller(createContext(createSession())).protected()).toBe("user-1")
            expect(await createCaller(createContext(createSession({ isLocked: true }))).protected()).toBe("user-1")
        })

        test("It should reject an unlocked call from a locked account as FORBIDDEN", async () => {
            const caller = createAuthCallerFactory()(createContext(createSession({ isLocked: true })))

            await expect(caller.unlocked()).rejects.toMatchObject({
                code: "FORBIDDEN",
                message: "Your account is locked.",
            })
        })

        test("It should reject an unlocked call without a session as UNAUTHORIZED", async () => {
            const caller = createAuthCallerFactory()(createContext(null))

            await expect(caller.unlocked()).rejects.toMatchObject({ code: "UNAUTHORIZED" })
        })

        test("It should let an unlocked call through from an unlocked account", async () => {
            const caller = createAuthCallerFactory()(createContext(createSession()))

            expect(await caller.unlocked()).toBe("user-1")
        })

        test("It should treat a missing lock flag as unlocked", async () => {
            const t = initTRPC.context<{ session: { user: { id: string } } | null }>().create()
            const procedures = createAuthProcedures(t)
            const router = t.router({
                unlocked: procedures.unlockedProcedure.query(opts => opts.ctx.session.user.id),
            })

            const caller = t.createCallerFactory(router)({ session: { user: { id: "user-2" } } })

            expect(await caller.unlocked()).toBe("user-2")
        })

        test("It should let an admin call through when the session says so", async () => {
            const caller = createAuthCallerFactory()(createContext(createSession({ isAdmin: true })))

            expect(await caller.admin()).toBe("user-1")
        })

        test("It should reject an admin call from a non-admin as FORBIDDEN", async () => {
            const caller = createAuthCallerFactory()(createContext(createSession()))

            await expect(caller.admin()).rejects.toMatchObject({
                code: "FORBIDDEN",
                message: "You are not allowed to do this.",
            })
        })

        test("It should reject an admin call from a locked admin as a locked account", async () => {
            const caller = createAuthCallerFactory()(createContext(createSession({ isAdmin: true, isLocked: true })))

            await expect(caller.admin()).rejects.toMatchObject({
                code: "FORBIDDEN",
                message: "Your account is locked.",
            })
        })

        test("It should reject an admin call without a session as UNAUTHORIZED", async () => {
            const caller = createAuthCallerFactory()(createContext(null))

            await expect(caller.admin()).rejects.toMatchObject({ code: "UNAUTHORIZED" })
        })

        test("It should tell administrators apart with the isAdmin option instead of the session", async () => {
            const isAdmin = vi.fn(async (ctx: { session: Session }) => ctx.session.roles.includes("admin"))
            const createCaller = createAuthCallerFactory({ isAdmin })

            const adminSession = createSession({ roles: ["admin"] })
            expect(await createCaller(createContext(adminSession)).admin()).toBe("user-1")
            expect(isAdmin).toHaveBeenCalledWith(expect.objectContaining({ session: adminSession }))

            // The session's own flag is ignored once the option is set
            await expect(createCaller(createContext(createSession({ isAdmin: true }))).admin()).rejects.toMatchObject({
                code: "FORBIDDEN",
            })
        })

        test("It should only override the fixed messages it is given", async () => {
            const createCaller = createAuthCallerFactory({ messages: { unauthorized: "Sign in first." } })

            await expect(createCaller(createContext(null)).protected()).rejects.toMatchObject({
                message: "Sign in first.",
            })
            await expect(
                createCaller(createContext(createSession({ isLocked: true }))).unlocked(),
            ).rejects.toMatchObject({
                message: "Your account is locked.",
            })
        })

        test("It should compute the messages from the context and the error key", async () => {
            const messages = vi.fn((ctx: Context, key: string) => `${ctx.locale}:${key}`)
            const createCaller = createAuthCallerFactory({ messages })

            await expect(createCaller(createContext(null)).protected()).rejects.toMatchObject({
                message: "en:unauthorized",
            })
            await expect(
                createCaller(createContext(createSession({ isLocked: true }))).unlocked(),
            ).rejects.toMatchObject({
                message: "en:accountLocked",
            })
            await expect(createCaller(createContext(createSession())).admin()).rejects.toMatchObject({
                message: "en:forbidden",
            })
            expect(messages).toHaveBeenCalledWith(
                expect.objectContaining({ locale: "en", session: null }),
                "unauthorized",
            )
        })

        test("It should type the session as set in the procedures requiring one", () => {
            const t = initTRPC.context<Context>().create()
            const procedures = createAuthProcedures(t)

            procedures.publicProcedure.query(opts => {
                expectTypeOf(opts.ctx.session).toEqualTypeOf<Session | null>()
            })
            procedures.protectedProcedure.query(opts => {
                expectTypeOf(opts.ctx.session).toEqualTypeOf<Session>()
                expectTypeOf(opts.ctx.locale).toEqualTypeOf<string>()
            })
            procedures.adminProcedure.query(opts => {
                expectTypeOf(opts.ctx.session).toEqualTypeOf<Session>()
            })
        })

        test("It should let the app build its own procedures on top of the auth ones", async () => {
            const t = initTRPC.context<Context>().create()
            const procedures = createAuthProcedures(t)

            // E.g. a role-based procedure adding a flag to the context, as a designer procedure would
            const designerProcedure = procedures.unlockedProcedure.use(opts => {
                if (!opts.ctx.session.isAdmin && !opts.ctx.session.roles.includes("designer")) {
                    throw new TRPCError({ code: "FORBIDDEN" })
                }

                return opts.next({ ctx: { isAdmin: opts.ctx.session.isAdmin } })
            })

            const router = t.router({
                sites: designerProcedure.query(opts => {
                    expectTypeOf(opts.ctx.isAdmin).toEqualTypeOf<boolean>()
                    return `${opts.ctx.session.user.id}:${opts.ctx.isAdmin}`
                }),
            })
            const createCaller = t.createCallerFactory(router)

            expect(await createCaller(createContext(createSession({ roles: ["designer"] }))).sites()).toBe(
                "user-1:false",
            )
            await expect(createCaller(createContext(createSession())).sites()).rejects.toMatchObject({
                code: "FORBIDDEN",
            })
        })
    })
})
