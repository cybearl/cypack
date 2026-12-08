import type pg from "pg"
import { afterEach, describe, expect, test } from "vitest"
import { createPgPool } from "@/drizzle/pool"

/**
 * A config pointing to a database that is never reached, the pools never connecting in these tests.
 */
const CONFIG: pg.PoolConfig = {
    connectionString: "postgres://user:password@localhost:5432/cypack",
}

describe("pool", () => {
    const pools = new Set<pg.Pool>()

    /**
     * Creates or reuses a pool, remembering it to end it after the test.
     * @param key The key of the pool.
     * @returns The pool.
     */
    function createTrackedPool(key: string): pg.Pool {
        const pool = createPgPool(CONFIG, key)
        pools.add(pool)

        return pool
    }

    afterEach(async () => {
        await Promise.all([...pools].filter(pool => !pool.ending).map(pool => pool.end()))
        pools.clear()
    })

    describe("createPgPool", () => {
        test("It should reuse the pool cached under the same key", () => {
            const pool = createTrackedPool("same-key")

            expect(createTrackedPool("same-key")).toBe(pool)
        })

        test("It should keep the pools of different keys apart", () => {
            expect(createTrackedPool("first-key")).not.toBe(createTrackedPool("second-key"))
        })

        test("It should share the pools through globalThis, across copies of the module", () => {
            const pool = createTrackedPool("global-key")
            const globalPools = (globalThis as Record<symbol, Map<string, pg.Pool> | undefined>)[
                Symbol.for("@cybearl/cypack/pgPools")
            ]

            expect(globalPools?.get("global-key")).toBe(pool)
        })

        test("It should replace a pool that has been ended", async () => {
            const pool = createTrackedPool("ended-key")
            await pool.end()

            const nextPool = createTrackedPool("ended-key")

            expect(nextPool).not.toBe(pool)
            expect(createTrackedPool("ended-key")).toBe(nextPool)
        })

        test("It should create the pool from the config", () => {
            const pool = createTrackedPool("config-key")

            expect(pool.options).toMatchObject({ connectionString: CONFIG.connectionString })
        })
    })
})
