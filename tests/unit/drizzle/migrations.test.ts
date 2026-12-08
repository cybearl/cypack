import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { runDatabaseMigrations, runDatabaseSchemaPush } from "@/drizzle/migrations"
import { nextLogger } from "@/main/nextLogger"

const mocks = vi.hoisted(() => ({
    migrate: vi.fn(),
    pushSchema: vi.fn(),
}))

vi.mock("drizzle-orm/node-postgres/migrator", () => ({
    migrate: mocks.migrate,
}))

vi.mock("drizzle-kit/api", () => ({
    pushSchema: mocks.pushSchema,
}))

/**
 * A stand-in for a Drizzle database, only ever handed to the mocked migrate and push functions.
 */
const db = { name: "db" } as unknown as NodePgDatabase<any>

/**
 * A stand-in for an app's schema module.
 */
const schema = { users: { name: "users" } }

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

/**
 * Mocks the result of the next schema push.
 * @param result The fields of the result to set, the others being those of a push with nothing to do.
 * @returns The mocked `apply` function of the push.
 */
function mockPushResult(result: { hasDataLoss?: boolean; warnings?: string[]; statementsToExecute?: string[] }) {
    const apply = vi.fn(async () => undefined)

    mocks.pushSchema.mockResolvedValueOnce({
        hasDataLoss: result.hasDataLoss ?? false,
        warnings: result.warnings ?? [],
        statementsToExecute: result.statementsToExecute ?? [],
        apply,
    })

    return apply
}

describe("migrations", () => {
    let migrationsFolder: string

    beforeEach(() => {
        migrationsFolder = mkdtempSync(path.join(os.tmpdir(), "cypack-migrations-"))
    })

    afterEach(() => {
        rmSync(migrationsFolder, { recursive: true, force: true })
        vi.restoreAllMocks()
        mocks.migrate.mockReset()
        mocks.pushSchema.mockReset()
    })

    /**
     * Writes an empty migrations journal into the migrations folder.
     */
    function writeJournal() {
        mkdirSync(path.join(migrationsFolder, "meta"))
        writeFileSync(path.join(migrationsFolder, "meta", "_journal.json"), "{}")
    }

    describe("runDatabaseMigrations", () => {
        test("It should run the migrations of a folder holding a journal", async () => {
            writeJournal()
            const logger = createLogger()

            await runDatabaseMigrations({
                db,
                migrationsFolder,
                migrationsTable: "migrations",
                logger,
            })

            expect(mocks.migrate).toHaveBeenCalledExactlyOnceWith(db, {
                migrationsFolder,
                migrationsTable: "migrations",
                migrationsSchema: undefined,
            })
            expect(mocks.pushSchema).not.toHaveBeenCalled()
            expect(logger.info).toHaveBeenCalledWith("Running database migrations...")
            expect(logger.success).toHaveBeenCalledWith("The database has been migrated successfully.")
        })

        test("It should push the fallback schema when the folder holds no journal", async () => {
            const logger = createLogger()
            const apply = mockPushResult({ statementsToExecute: ["CREATE TABLE users"] })

            await runDatabaseMigrations({
                db,
                migrationsFolder,
                fallbackSchema: schema,
                logger,
            })

            expect(mocks.migrate).not.toHaveBeenCalled()
            expect(mocks.pushSchema).toHaveBeenCalledExactlyOnceWith(schema, db)
            expect(apply).toHaveBeenCalledOnce()
            expect(logger.info).toHaveBeenCalledWith(
                `No migrations found at: "${migrationsFolder}", falling back to direct push...`,
            )
        })

        test("It should throw when the folder holds no journal and there is no fallback schema", async () => {
            await expect(
                runDatabaseMigrations({
                    db,
                    migrationsFolder,
                    logger: createLogger(),
                }),
            ).rejects.toThrow(`No migrations found at: "${migrationsFolder}"`)
            expect(mocks.migrate).not.toHaveBeenCalled()
            expect(mocks.pushSchema).not.toHaveBeenCalled()
        })

        test("It should pass the data loss setting on to the fallback push", async () => {
            const apply = mockPushResult({
                hasDataLoss: true,
                statementsToExecute: ["DROP TABLE users"],
            })

            await expect(
                runDatabaseMigrations({
                    db,
                    migrationsFolder,
                    fallbackSchema: schema,
                    allowDataLoss: false,
                    logger: createLogger(),
                }),
            ).rejects.toThrow("data loss")
            expect(apply).not.toHaveBeenCalled()
        })

        test("It should rethrow a failing migration", async () => {
            writeJournal()
            const logger = createLogger()
            mocks.migrate.mockRejectedValueOnce(new Error("Syntax error"))

            await expect(
                runDatabaseMigrations({
                    db,
                    migrationsFolder,
                    logger,
                }),
            ).rejects.toThrow("Syntax error")
            expect(logger.success).not.toHaveBeenCalled()
        })

        test("It should log through nextLogger by default", async () => {
            writeJournal()
            const infoSpy = vi.spyOn(nextLogger, "info").mockImplementation(() => undefined)
            const successSpy = vi.spyOn(nextLogger, "success").mockImplementation(() => undefined)

            await runDatabaseMigrations({ db, migrationsFolder })

            expect(infoSpy).toHaveBeenCalledWith("Running database migrations...")
            expect(successSpy).toHaveBeenCalledWith("The database has been migrated successfully.")
        })
    })

    describe("runDatabaseSchemaPush", () => {
        test("It should apply the statements of the push", async () => {
            const logger = createLogger()
            const apply = mockPushResult({ statementsToExecute: ["CREATE TABLE users", "CREATE TABLE roles"] })

            await runDatabaseSchemaPush({
                db,
                schema,
                logger,
            })

            expect(mocks.pushSchema).toHaveBeenCalledExactlyOnceWith(schema, db)
            expect(apply).toHaveBeenCalledOnce()
            expect(logger.info).toHaveBeenCalledWith("Pushing database schema via Drizzle direct push...")
            expect(logger.success).toHaveBeenCalledWith(
                "The database schema has been pushed successfully (2 statements).",
            )
        })

        test("It should apply nothing when the schema is already up to date", async () => {
            const logger = createLogger()
            const apply = mockPushResult({})

            await runDatabaseSchemaPush({
                db,
                schema,
                logger,
            })

            expect(apply).not.toHaveBeenCalled()
            expect(logger.success).toHaveBeenCalledExactlyOnceWith(
                "The database schema is already up to date, nothing to push.",
            )
        })

        test("It should log each warning of the push", async () => {
            const logger = createLogger()
            mockPushResult({ warnings: ["First warning", "Second warning"] })

            await runDatabaseSchemaPush({
                db,
                schema,
                logger,
            })

            expect(logger.warn).toHaveBeenNthCalledWith(1, "First warning")
            expect(logger.warn).toHaveBeenNthCalledWith(2, "Second warning")
        })

        test("It should apply a push losing data by default, with a warning", async () => {
            const logger = createLogger()
            const apply = mockPushResult({
                hasDataLoss: true,
                statementsToExecute: ["DROP TABLE users"],
            })

            await runDatabaseSchemaPush({
                db,
                schema,
                logger,
            })

            expect(apply).toHaveBeenCalledOnce()
            expect(logger.warn).toHaveBeenCalledWith("Drizzle push reports potential data loss; applying anyway.")
        })

        test("It should throw instead of applying a push losing data when data loss isn't allowed", async () => {
            const apply = mockPushResult({
                hasDataLoss: true,
                statementsToExecute: ["DROP TABLE users"],
            })

            await expect(
                runDatabaseSchemaPush({
                    db,
                    schema,
                    allowDataLoss: false,
                    logger: createLogger(),
                }),
            ).rejects.toThrow("Drizzle push reports potential data loss")
            expect(apply).not.toHaveBeenCalled()
        })
    })
})
