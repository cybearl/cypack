import pg from "pg"

/**
 * The global registry of the pools, a symbol from the global registry so that every copy of this module
 * (hot reloads, separate server bundles) shares it.
 */
const PG_POOLS_KEY = Symbol.for("@cybearl/cypack/pgPools")

/**
 * Returns the pools cached on `globalThis`, creating the registry on first use.
 * @returns The pools, by key.
 */
function getPgPools(): Map<string, pg.Pool> {
    const globalStore = globalThis as typeof globalThis & { [PG_POOLS_KEY]?: Map<string, pg.Pool> }

    globalStore[PG_POOLS_KEY] ??= new Map()
    return globalStore[PG_POOLS_KEY]
}

/**
 * Returns the pg pool cached on `globalThis` under a key, or creates and caches it, so that hot reloads
 * and server bundles evaluating the module again reuse one pool instead of opening new connections.
 * @param config The pool's config, only read when the pool is created.
 * @param key The key the pool is cached under, to keep several pools apart (optional, defaults to "default").
 * @returns The cached pool, or a new one when there is none yet or it has been ended.
 */
export function createPgPool(config: pg.PoolConfig, key = "default"): pg.Pool {
    const pools = getPgPools()
    const cachedPool = pools.get(key)
    if (cachedPool && !cachedPool.ending && !cachedPool.ended) return cachedPool

    const pool = new pg.Pool(config)
    pools.set(key, pool)

    return pool
}
