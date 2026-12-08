import { afterEach, describe, expect, test, vi } from "vitest"
import { checkEnvironmentVariables, getPublicRuntimeEnv, getRuntimeEnv } from "@/main/env"

afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

describe("env", () => {
    describe("getRuntimeEnv", () => {
        test("It should read process.env on the server", () => {
            vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.com")

            expect(getRuntimeEnv("NEXT_PUBLIC_APP_URL")).toBe("https://app.example.com")
            expect(getRuntimeEnv("CYPACK_UNSET_VARIABLE")).toBeUndefined()
        })

        test("It should read the window global in the browser, not process.env", () => {
            vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://build-time.example.com")
            vi.stubGlobal("window", { __PUBLIC_ENV__: { NEXT_PUBLIC_APP_URL: "https://app.example.com" } })

            expect(getRuntimeEnv("NEXT_PUBLIC_APP_URL")).toBe("https://app.example.com")
            expect(getRuntimeEnv("NEXT_PUBLIC_OTHER")).toBeUndefined()
        })

        test("It should read a custom window global", () => {
            vi.stubGlobal("window", { __APP_ENV__: { NEXT_PUBLIC_APP_URL: "https://app.example.com" } })

            expect(getRuntimeEnv("NEXT_PUBLIC_APP_URL", { globalName: "__APP_ENV__" })).toBe("https://app.example.com")
            expect(getRuntimeEnv("NEXT_PUBLIC_APP_URL")).toBeUndefined()
        })

        test("It should return undefined in the browser without the window global or for inherited keys", () => {
            vi.stubGlobal("window", {})
            expect(getRuntimeEnv("NEXT_PUBLIC_APP_URL")).toBeUndefined()

            vi.stubGlobal("window", { __PUBLIC_ENV__: {} })
            expect(getRuntimeEnv("toString")).toBeUndefined()
        })
    })

    describe("getPublicRuntimeEnv", () => {
        test("It should collect the prefixed variables that are set and leave out the others", () => {
            vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.com")
            vi.stubEnv("NEXT_PUBLIC_EMPTY", "")
            vi.stubEnv("DATABASE_URL", "postgres://secret")

            expect(
                getPublicRuntimeEnv([
                    "NODE_ENV",
                    "NEXT_PUBLIC_APP_URL",
                    "NEXT_PUBLIC_EMPTY",
                    "NEXT_PUBLIC_UNSET",
                    "DATABASE_URL",
                ]),
            ).toEqual({
                NEXT_PUBLIC_APP_URL: "https://app.example.com",
                NEXT_PUBLIC_EMPTY: "",
            })
        })

        test("It should use a custom prefix", () => {
            vi.stubEnv("PUBLIC_APP_URL", "https://app.example.com")
            vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://other.example.com")

            expect(getPublicRuntimeEnv(["PUBLIC_APP_URL", "NEXT_PUBLIC_APP_URL"], { prefix: "PUBLIC_" })).toEqual({
                PUBLIC_APP_URL: "https://app.example.com",
            })
        })

        test("It should refuse an empty prefix, which would let private variables through", () => {
            expect(() => getPublicRuntimeEnv(["DATABASE_URL"], { prefix: "" })).toThrow()
        })

        test("It should read the window global in the browser", () => {
            vi.stubGlobal("window", { __PUBLIC_ENV__: { NEXT_PUBLIC_APP_URL: "https://app.example.com" } })

            expect(getPublicRuntimeEnv(["NEXT_PUBLIC_APP_URL", "NEXT_PUBLIC_UNSET"])).toEqual({
                NEXT_PUBLIC_APP_URL: "https://app.example.com",
            })
        })
    })

    describe("checkEnvironmentVariables with runtime values", () => {
        test("It should accept the public variables read from the window global in the browser", () => {
            vi.spyOn(console, "log").mockImplementation(() => undefined)
            vi.stubEnv("NODE_ENV", "development")
            vi.stubGlobal("window", { __PUBLIC_ENV__: { NEXT_PUBLIC_APP_URL: "https://app.example.com" } })

            const requiredVars = {
                public: ["NODE_ENV", "NEXT_PUBLIC_APP_URL"],
                private: ["DATABASE_URL"],
            }

            expect(() =>
                checkEnvironmentVariables(requiredVars, {
                    NODE_ENV: process.env.NODE_ENV,
                    NEXT_PUBLIC_APP_URL: getRuntimeEnv("NEXT_PUBLIC_APP_URL"),
                    DATABASE_URL: getRuntimeEnv("DATABASE_URL"),
                }),
            ).not.toThrow()
        })

        test("It should report a public variable missing from the window global in the browser", () => {
            vi.stubEnv("NODE_ENV", "development")
            vi.stubGlobal("window", { __PUBLIC_ENV__: {} })

            const requiredVars = {
                public: ["NEXT_PUBLIC_APP_URL"],
                private: [],
            }

            expect(() =>
                checkEnvironmentVariables(requiredVars, {
                    NEXT_PUBLIC_APP_URL: getRuntimeEnv("NEXT_PUBLIC_APP_URL"),
                }),
            ).toThrow("NEXT_PUBLIC_APP_URL")
        })

        test("It should never send a private variable, even when listed as public by mistake", () => {
            vi.stubEnv("DATABASE_URL", "postgres://secret")

            const requiredVars = {
                public: ["NEXT_PUBLIC_APP_URL", "DATABASE_URL"],
                private: ["DATABASE_URL"],
            }

            expect(getPublicRuntimeEnv(requiredVars.public)).not.toHaveProperty("DATABASE_URL")
        })
    })
})
