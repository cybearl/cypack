import { afterEach, describe, expect, test, vi } from "vitest"
import { runDatabaseSeeders } from "@/drizzle/seeders"
import { nextLogger } from "@/main/nextLogger"

/**
 * Creates a logger whose methods are mocks.
 * @returns The logger.
 */
function createLogger() {
    return {
        info: vi.fn(),
        success: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
    }
}

describe("seeders", () => {
    afterEach(() => {
        vi.restoreAllMocks()
        vi.unstubAllEnvs()
    })

    describe("runDatabaseSeeders", () => {
        test("It should run the core seeders, then the sample ones, one at a time and in order", async () => {
            const calls: string[] = []
            const logger = createLogger()

            /**
             * Creates a seeder recording when it starts and ends.
             * @param name The name of the seeder.
             * @returns The seeder.
             */
            function createSeeder(name: string) {
                return async () => {
                    calls.push(`${name}:start`)
                    await Promise.resolve()
                    calls.push(`${name}:end`)
                }
            }

            const failedSeeders = await runDatabaseSeeders({
                core: {
                    roles: createSeeder("roles"),
                    config: createSeeder("config"),
                },
                samples: {
                    users: createSeeder("users"),
                },
                includeSamples: true,
                logger,
            })

            expect(failedSeeders).toEqual([])
            expect(calls).toEqual([
                "roles:start",
                "roles:end",
                "config:start",
                "config:end",
                "users:start",
                "users:end",
            ])
            expect(logger.info).toHaveBeenCalledWith("Running database seeders...")
            expect(logger.success).toHaveBeenCalledWith("Seeder 'roles' completed successfully.")
            expect(logger.success).toHaveBeenLastCalledWith("The database has been seeded successfully.")
        })

        test("It should skip the sample seeders when told to", async () => {
            const core = vi.fn()
            const sample = vi.fn()

            await runDatabaseSeeders({
                core: { core },
                samples: { sample },
                includeSamples: false,
                logger: createLogger(),
            })

            expect(core).toHaveBeenCalledOnce()
            expect(sample).not.toHaveBeenCalled()
        })

        test("It should skip the sample seeders in production by default", async () => {
            vi.stubEnv("NODE_ENV", "production")
            const sample = vi.fn()

            await runDatabaseSeeders({
                core: {},
                samples: { sample },
                logger: createLogger(),
            })

            expect(sample).not.toHaveBeenCalled()
        })

        test("It should run the sample seeders outside of production by default", async () => {
            vi.stubEnv("NODE_ENV", "development")
            const sample = vi.fn()

            await runDatabaseSeeders({
                core: {},
                samples: { sample },
                logger: createLogger(),
            })

            expect(sample).toHaveBeenCalledOnce()
        })

        test("It should log a failing seeder, keep going and report it instead of a success", async () => {
            const error = new Error("Duplicate key")
            const logger = createLogger()
            const next = vi.fn()

            const failedSeeders = await runDatabaseSeeders({
                core: {
                    roles: () => Promise.reject(error),
                    config: () => {
                        throw new Error("Invalid config")
                    },
                    next,
                },
                logger,
            })

            expect(failedSeeders).toEqual(["roles", "config"])
            expect(next).toHaveBeenCalledOnce()
            expect(logger.error).toHaveBeenCalledWith("An error occurred while running seeder 'roles'", { data: error })
            expect(logger.error).toHaveBeenLastCalledWith(
                "The database seeding finished with failures (roles, config).",
            )
            expect(logger.success).not.toHaveBeenCalledWith("The database has been seeded successfully.")
        })

        test("It should log through nextLogger by default", async () => {
            const infoSpy = vi.spyOn(nextLogger, "info").mockImplementation(() => undefined)
            const successSpy = vi.spyOn(nextLogger, "success").mockImplementation(() => undefined)

            await runDatabaseSeeders({ core: {} })

            expect(infoSpy).toHaveBeenCalledWith("Running database seeders...")
            expect(successSpy).toHaveBeenCalledWith("The database has been seeded successfully.")
        })
    })
})
