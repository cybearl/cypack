import {
    type DatabaseMigrationsOptions,
    type DatabaseSchemaPushOptions,
    runDatabaseMigrations,
    runDatabaseSchemaPush,
} from "@/drizzle/migrations"
import { createPgPool } from "@/drizzle/pool"
import {
    type DatabaseLogger,
    type DatabaseSeeder,
    type DatabaseSeedersOptions,
    runDatabaseSeeders,
} from "@/drizzle/seeders"

export type {
    // Logger
    DatabaseLogger,
    // Migrations
    DatabaseMigrationsOptions,
    DatabaseSchemaPushOptions,
    // Seeders
    DatabaseSeeder,
    DatabaseSeedersOptions,
}
export {
    // Pool
    createPgPool,
    // Migrations
    runDatabaseMigrations,
    runDatabaseSchemaPush,
    // Seeders
    runDatabaseSeeders,
}
