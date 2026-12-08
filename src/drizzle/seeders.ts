import { type NextLoggerInstance, nextLogger } from "@/main/nextLogger"

/**
 * The logger the database utilities report their progress to, `nextLogger` or any logger with the same methods.
 */
export type DatabaseLogger = Pick<NextLoggerInstance, "info" | "success" | "warn" | "error">

/**
 * A database seeder, called without arguments, expected to be idempotent as it runs on every start.
 */
export type DatabaseSeeder = () => Promise<void> | void

/**
 * The options of `runDatabaseSeeders`.
 */
export type DatabaseSeedersOptions = {
    /**
     * The seeders that run in every environment, by name, run in order.
     */
    core: Record<string, DatabaseSeeder>

    /**
     * The seeders filling the database with sample data, by name, run after the core ones (optional).
     */
    samples?: Record<string, DatabaseSeeder>

    /**
     * Whether to run the sample seeders (optional, defaults to `true` unless `NODE_ENV` is "production").
     */
    includeSamples?: boolean

    /**
     * The logger the progress is reported to (optional, defaults to `nextLogger`).
     */
    logger?: DatabaseLogger
}

/**
 * Runs the core seeders, then the sample ones outside of production, one at a time, a failing seeder
 * is logged and doesn't stop the next ones.
 * @param options The seeders to run, and how.
 * @returns The names of the seeders that failed, empty when all of them succeeded.
 */
export async function runDatabaseSeeders(options: DatabaseSeedersOptions): Promise<string[]> {
    const logger = options.logger ?? nextLogger
    const includeSamples = options.includeSamples ?? process.env.NODE_ENV !== "production"

    const seeders = Object.entries(options.core)
    if (includeSamples && options.samples) seeders.push(...Object.entries(options.samples))

    const failedSeeders: string[] = []

    logger.info("Running database seeders...")

    for (const [name, seeder] of seeders) {
        try {
            await seeder()
            logger.success(`Seeder '${name}' completed successfully.`)
        } catch (error) {
            failedSeeders.push(name)
            logger.error(`An error occurred while running seeder '${name}'`, { data: error })
        }
    }

    if (failedSeeders.length > 0) {
        logger.error(`The database seeding finished with failures (${failedSeeders.join(", ")}).`)
    } else {
        logger.success("The database has been seeded successfully.")
    }

    return failedSeeders
}
