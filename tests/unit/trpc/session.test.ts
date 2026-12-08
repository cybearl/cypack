import type { IncomingHttpHeaders } from "node:http"
import { initTRPC } from "@trpc/server"
import type { CreateNextContextOptions } from "@trpc/server/adapters/next"
import type { GetServerSideProps, GetServerSidePropsContext, NextApiRequest, NextApiResponse } from "next"
import { afterEach, describe, expect, expectTypeOf, test, vi } from "vitest"
import { nextLogger } from "@/main/nextLogger"
import { createAuthProcedures } from "@/trpc/procedures"
import { createSessionHelpers } from "@/trpc/session"

type Session = {
    user: {
        id: string
        isLocked: boolean
    }
    isAdmin: boolean
    locale: string | null
}

const SESSION: Session = {
    user: {
        id: "user-1",
        isLocked: false,
    },
    isAdmin: false,
    locale: "fr",
}

/**
 * Creates a fake request and response, the request carrying a session cookie and a language.
 * @returns The request and response.
 */
function createRequestOptions() {
    const headers: IncomingHttpHeaders = {
        cookie: "session=abc",
        "accept-language": "fr-FR",
    }

    return {
        req: { headers },
        res: { statusCode: 200 },
    }
}

/**
 * Creates a logger whose methods are mocks.
 * @returns The logger.
 */
function createLogger() {
    return {
        warn: vi.fn(),
    }
}

describe("session", () => {
    afterEach(() => {
        vi.restoreAllMocks()
    })

    describe("createSessionHelpers", () => {
        describe("loadSession", () => {
            test("It should load the session from the request's headers as Web headers", async () => {
                const getSession = vi.fn(async (_headers: Headers): Promise<Session | null> => SESSION)
                const helpers = createSessionHelpers(getSession)

                expect(await helpers.loadSession(createRequestOptions().req.headers)).toBe(SESSION)

                const headers = getSession.mock.calls[0][0]
                expect(headers).toBeInstanceOf(Headers)
                expect(headers.get("cookie")).toBe("session=abc")
                expect(headers.get("accept-language")).toBe("fr-FR")
            })

            test("It should resolve null when there is no session", async () => {
                const helpers = createSessionHelpers(async (): Promise<Session | undefined> => undefined)

                expect(await helpers.loadSession({})).toBeNull()
            })

            test("It should log a failure and resolve null instead of throwing", async () => {
                const error = new Error("Database unreachable")
                const logger = createLogger()
                const helpers = createSessionHelpers(async (): Promise<Session> => Promise.reject(error), { logger })

                expect(await helpers.loadSession({})).toBeNull()
                expect(logger.warn).toHaveBeenCalledExactlyOnceWith("Failed to load session on server-side", {
                    data: error,
                })
            })

            test("It should log failures through nextLogger by default", async () => {
                const warnSpy = vi.spyOn(nextLogger, "warn").mockImplementation(() => undefined)
                const helpers = createSessionHelpers(async (): Promise<Session> => Promise.reject(new Error("Down")))

                await helpers.loadSession({})

                expect(warnSpy).toHaveBeenCalledOnce()
            })
        })

        describe("withSession", () => {
            test("It should call the handler with the request context and its session", async () => {
                const helpers = createSessionHelpers(async (): Promise<Session> => SESSION)
                const handler = vi.fn(
                    async (_ctx: { req: { headers: IncomingHttpHeaders } }, session: Session | null) => ({
                        props: { userId: session?.user.id ?? null },
                    }),
                )
                const ctx = createRequestOptions()

                const result = await helpers.withSession(handler)(ctx)

                expect(result).toEqual({ props: { userId: "user-1" } })
                expect(handler).toHaveBeenCalledExactlyOnceWith(ctx, SESSION)
            })

            test("It should pass a null session when loading it fails", async () => {
                const logger = createLogger()
                const helpers = createSessionHelpers(async (): Promise<Session> => Promise.reject(new Error("Down")), {
                    logger,
                })
                const handler = vi.fn((_ctx: unknown, session: Session | null) => session)

                expect(await helpers.withSession(handler)(createRequestOptions())).toBeNull()
            })

            test("It should take the context type of a Next.js getServerSideProps it is assigned to", () => {
                const helpers = createSessionHelpers(async (): Promise<Session> => SESSION)

                const getServerSideProps: GetServerSideProps<{ userId: string | null }> = helpers.withSession(
                    async (ctx, session) => {
                        expectTypeOf(ctx).toEqualTypeOf<GetServerSidePropsContext>()
                        expectTypeOf(session).toEqualTypeOf<Session | null>()

                        return { props: { userId: session?.user.id ?? null } }
                    },
                )

                expect(getServerSideProps).toBeTypeOf("function")
            })
        })

        describe("createContext", () => {
            test("It should hold the request's session, request and response", async () => {
                const helpers = createSessionHelpers(async (): Promise<Session> => SESSION)
                const opts = createRequestOptions()

                const context = await helpers.createContext(opts)

                expect(context).toEqual({
                    session: SESSION,
                    req: opts.req,
                    res: opts.res,
                })
                expect(context.req).toBe(opts.req)
            })

            test("It should hold a null session when loading it fails", async () => {
                const logger = createLogger()
                const helpers = createSessionHelpers(async (): Promise<Session> => Promise.reject(new Error("Down")), {
                    logger,
                })

                const context = await helpers.createContext(createRequestOptions())

                expect(context.session).toBeNull()
                expect(logger.warn).toHaveBeenCalledOnce()
            })

            test("It should use an already loaded session instead of loading it again", async () => {
                const getSession = vi.fn(async (): Promise<Session> => SESSION)
                const helpers = createSessionHelpers(getSession)

                expect((await helpers.createContext(createRequestOptions(), SESSION)).session).toBe(SESSION)
                expect((await helpers.createContext(createRequestOptions(), null)).session).toBeNull()
                expect(getSession).not.toHaveBeenCalled()
            })

            test("It should add the fields returned by the extend hook, which gets the base context", async () => {
                const extend = vi.fn(
                    async (context: { session: Session | null; req: { headers: IncomingHttpHeaders } }) => ({
                        locale: context.session?.locale ?? context.req.headers["accept-language"] ?? "en",
                        translator: (key: string) => `${key}!`,
                    }),
                )
                const helpers = createSessionHelpers(async (): Promise<Session> => SESSION, { extend })
                const opts = createRequestOptions()

                const context = await helpers.createContext(opts)

                expect(context.locale).toBe("fr")
                expect(context.translator("forbidden")).toBe("forbidden!")
                expect(context.session).toBe(SESSION)
                expect(extend).toHaveBeenCalledExactlyOnceWith({
                    session: SESSION,
                    req: opts.req,
                    res: opts.res,
                })
            })

            test("It should not let the extend hook override the session, request or response", async () => {
                const helpers = createSessionHelpers(async (): Promise<Session> => SESSION, {
                    extend: () => ({ session: null, locale: "en" }),
                })

                const context = await helpers.createContext(createRequestOptions())

                expect(context.session).toBe(SESSION)
                expect(context.locale).toBe("en")
            })

            test("It should type the context after tRPC's Next.js options and fit the auth procedures", () => {
                const helpers = createSessionHelpers(async (_headers: Headers): Promise<Session | null> => SESSION, {
                    extend: context => ({ locale: context.session?.locale ?? "en" }),
                })

                /**
                 * Creates the context of a request, as an app would for its tRPC handler.
                 * @param opts The options from tRPC's Next.js adapter.
                 * @returns The context.
                 */
                function createContext(opts: CreateNextContextOptions) {
                    return helpers.createContext(opts)
                }

                type Context = Awaited<ReturnType<typeof createContext>>

                expectTypeOf<Context["session"]>().toEqualTypeOf<Session | null>()
                expectTypeOf<Context["req"]>().toEqualTypeOf<NextApiRequest>()
                expectTypeOf<Context["res"]>().toEqualTypeOf<NextApiResponse>()
                expectTypeOf<Context["locale"]>().toEqualTypeOf<string>()

                const t = initTRPC.context<Context>().create()
                const procedures = createAuthProcedures(t)

                procedures.protectedProcedure.query(opts => {
                    expectTypeOf(opts.ctx.session).toEqualTypeOf<Session>()
                    expectTypeOf(opts.ctx.req).toEqualTypeOf<NextApiRequest>()
                    expectTypeOf(opts.ctx.locale).toEqualTypeOf<string>()
                })

                expect(createContext).toBeTypeOf("function")
            })
        })
    })
})
