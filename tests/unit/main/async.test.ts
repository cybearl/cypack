import { afterEach, describe, expect, test, vi } from "vitest"
import { createAsyncCache, createKeyedLock, getBackoffDelay, mapWithConcurrency, sleep } from "@/main/async"

/**
 * Lets every pending promise callback run, by waiting for a real timer of 0 ms.
 */
function flushTasks(): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, 0))
}

describe("async", () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    describe("sleep", () => {
        test("It should resolve once the time has elapsed, not before", async () => {
            vi.useFakeTimers()
            const onResolved = vi.fn()

            sleep(1000).then(onResolved)

            await vi.advanceTimersByTimeAsync(999)
            expect(onResolved).not.toHaveBeenCalled()

            await vi.advanceTimersByTimeAsync(1)
            expect(onResolved).toHaveBeenCalledOnce()
        })

        test("It should wait no time for a negative or NaN duration", async () => {
            vi.useFakeTimers()
            const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout")

            const sleeping = Promise.all([sleep(-5), sleep(Number.NaN)])

            expect(setTimeoutSpy.mock.calls.map(call => call[1])).toEqual([0, 0])
            await vi.advanceTimersByTimeAsync(0)
            await expect(sleeping).resolves.toEqual([undefined, undefined])
        })
    })

    describe("getBackoffDelay", () => {
        test("It should start from the base delay on the first attempt", () => {
            expect(getBackoffDelay(1, 500, 60_000)).toBe(500)
        })

        test("It should double the delay on each attempt", () => {
            expect([2, 3, 4, 5].map(attempt => getBackoffDelay(attempt, 500, 60_000))).toEqual([1000, 2000, 4000, 8000])
        })

        test("It should cap the delay at the maximum", () => {
            expect(getBackoffDelay(10, 500, 60_000)).toBe(60_000)
        })

        test("It should treat an attempt below 1, or NaN, as the first one", () => {
            expect(getBackoffDelay(0, 500, 60_000)).toBe(500)
            expect(getBackoffDelay(-3, 500, 60_000)).toBe(500)
            expect(getBackoffDelay(Number.NaN, 500, 60_000)).toBe(500)
        })

        test("It should stay at the maximum for huge attempts instead of overflowing", () => {
            expect(getBackoffDelay(5000, 500, 60_000)).toBe(60_000)
            expect(getBackoffDelay(5000, 0, 60_000)).toBe(0)
        })

        test("It should return the maximum when it's below the base delay", () => {
            expect(getBackoffDelay(1, 500, 100)).toBe(100)
        })

        test("It should throw on a negative or NaN delay", () => {
            expect(() => getBackoffDelay(1, -1, 1000)).toThrow(RangeError)
            expect(() => getBackoffDelay(1, 500, Number.NaN)).toThrow(RangeError)
        })
    })

    describe("mapWithConcurrency", () => {
        test("It should return the results in the order of the items, whatever order they finish in", async () => {
            const results = await mapWithConcurrency([30, 10, 20], 3, async delay => {
                await new Promise(resolve => setTimeout(resolve, delay))
                return delay * 2
            })

            expect(results).toEqual([60, 20, 40])
        })

        test("It should pass each item's index to the mapper", async () => {
            expect(await mapWithConcurrency(["a", "b", "c"], 2, async (item, index) => `${item}${index}`)).toEqual([
                "a0",
                "b1",
                "c2",
            ])
        })

        test("It should never run more calls than the limit at once", async () => {
            let running = 0
            let maxRunning = 0

            await mapWithConcurrency(
                Array.from({ length: 10 }, (_, index) => index),
                3,
                async () => {
                    running++
                    maxRunning = Math.max(maxRunning, running)
                    await new Promise(resolve => setTimeout(resolve, 5))
                    running--
                },
            )

            expect(maxRunning).toBe(3)
        })

        test("It should start the next item as soon as any call finishes (a sliding pool, not batches)", async () => {
            const slow = Promise.withResolvers<void>()
            const started: number[] = []

            const mapping = mapWithConcurrency([0, 1, 2, 3], 2, async index => {
                started.push(index)
                if (index === 0) await slow.promise
                return index
            })

            await flushTasks()

            // Item 0 still runs, yet the free slot already went through items 1, 2 and 3
            expect(started).toEqual([0, 1, 2, 3])

            slow.resolve()
            expect(await mapping).toEqual([0, 1, 2, 3])
        })

        test("It should accept a synchronous mapper", async () => {
            expect(await mapWithConcurrency([1, 2, 3], 2, item => item + 1)).toEqual([2, 3, 4])
        })

        test("It should return an empty array for no items", async () => {
            const mapper = vi.fn()

            expect(await mapWithConcurrency([], 4, mapper)).toEqual([])
            expect(mapper).not.toHaveBeenCalled()
        })

        test("It should run every item at once with an infinite limit", async () => {
            let running = 0
            let maxRunning = 0

            await mapWithConcurrency([1, 2, 3, 4], Number.POSITIVE_INFINITY, async () => {
                running++
                maxRunning = Math.max(maxRunning, running)
                await new Promise(resolve => setTimeout(resolve, 5))
                running--
            })

            expect(maxRunning).toBe(4)
        })

        test("It should floor a fractional limit", async () => {
            let running = 0
            let maxRunning = 0

            await mapWithConcurrency([1, 2, 3, 4], 2.9, async () => {
                running++
                maxRunning = Math.max(maxRunning, running)
                await new Promise(resolve => setTimeout(resolve, 5))
                running--
            })

            expect(maxRunning).toBe(2)
        })

        test("It should reject a limit of 0, a negative one or NaN without calling the mapper", async () => {
            const mapper = vi.fn()

            await expect(mapWithConcurrency([1, 2], 0, mapper)).rejects.toThrow(RangeError)
            await expect(mapWithConcurrency([1, 2], -1, mapper)).rejects.toThrow(RangeError)
            await expect(mapWithConcurrency([1, 2], 0.5, mapper)).rejects.toThrow(RangeError)
            await expect(mapWithConcurrency([1, 2], Number.NaN, mapper)).rejects.toThrow(RangeError)
            expect(mapper).not.toHaveBeenCalled()
        })

        test("It should start no new item after the first rejection and reject with its error", async () => {
            const slow = Promise.withResolvers<void>()
            const started: number[] = []

            const mapping = mapWithConcurrency([0, 1, 2, 3, 4], 2, async index => {
                started.push(index)
                if (index === 0) await slow.promise
                if (index === 1) throw new Error("item 1 failed")

                return index
            })

            await expect(mapping).rejects.toThrow("item 1 failed")

            // Item 0, still running when item 1 failed, finishes without starting another one
            slow.resolve()
            await flushTasks()

            expect(started).toEqual([0, 1])
        })

        test("It should reject with the first error when several calls fail", async () => {
            const mapping = mapWithConcurrency([0, 1], 2, async index => {
                await new Promise(resolve => setTimeout(resolve, index === 0 ? 20 : 5))
                throw new Error(`item ${index} failed`)
            })

            await expect(mapping).rejects.toThrow("item 1 failed")
        })

        test("It should turn a mapper throwing synchronously into a rejection", async () => {
            const mapping = mapWithConcurrency([1], 1, () => {
                throw new Error("sync failure")
            })

            await expect(mapping).rejects.toThrow("sync failure")
        })
    })

    describe("createAsyncCache", () => {
        test("It should share one load between concurrent callers", async () => {
            const load = Promise.withResolvers<string>()
            const loader = vi.fn(() => load.promise)
            const cache = createAsyncCache(loader, { ttlMs: 1000 })

            const first = cache.get()
            const second = cache.get()
            load.resolve("value")

            expect(await Promise.all([first, second])).toEqual(["value", "value"])
            expect(loader).toHaveBeenCalledOnce()
        })

        test("It should serve the cached value until the TTL elapses, then load it again", async () => {
            vi.useFakeTimers()
            let version = 0
            const loader = vi.fn(async () => ++version)
            const cache = createAsyncCache(loader, { ttlMs: 1000 })

            expect(await cache.get()).toBe(1)

            vi.advanceTimersByTime(999)
            expect(await cache.get()).toBe(1)

            vi.advanceTimersByTime(1)
            expect(await cache.get()).toBe(2)
            expect(loader).toHaveBeenCalledTimes(2)
        })

        test("It should load on every call with a TTL of 0, while still sharing concurrent loads", async () => {
            const loader = vi.fn(async () => "value")
            const cache = createAsyncCache(loader, { ttlMs: 0 })

            await Promise.all([cache.get(), cache.get()])
            await cache.get()

            expect(loader).toHaveBeenCalledTimes(2)
        })

        test("It should keep the value forever with an infinite TTL", async () => {
            vi.useFakeTimers()
            const loader = vi.fn(async () => "value")
            const cache = createAsyncCache(loader, { ttlMs: Number.POSITIVE_INFINITY })

            await cache.get()
            vi.advanceTimersByTime(365 * 24 * 60 * 60 * 1000)
            await cache.get()

            expect(loader).toHaveBeenCalledOnce()
        })

        test("It should reject and cache nothing when a load fails with no value to fall back to", async () => {
            const loader = vi.fn().mockRejectedValueOnce(new Error("unreachable")).mockResolvedValueOnce("value")
            const cache = createAsyncCache<string>(loader, {
                ttlMs: 1000,
                serveStaleOnError: true,
            })

            await expect(cache.get()).rejects.toThrow("unreachable")
            expect(await cache.get()).toBe("value")
            expect(loader).toHaveBeenCalledTimes(2)
        })

        test("It should reject a failed refresh by default, even with an expired value held", async () => {
            vi.useFakeTimers()
            const loader = vi.fn().mockResolvedValueOnce("first").mockRejectedValueOnce(new Error("unreachable"))
            const cache = createAsyncCache<string>(loader, { ttlMs: 1000 })

            expect(await cache.get()).toBe("first")
            vi.advanceTimersByTime(1000)

            await expect(cache.get()).rejects.toThrow("unreachable")
        })

        test("It should serve the stale value when a refresh fails with serveStaleOnError, then retry later", async () => {
            vi.useFakeTimers()
            const loader = vi
                .fn()
                .mockResolvedValueOnce("first")
                .mockRejectedValueOnce(new Error("unreachable"))
                .mockResolvedValueOnce("second")
            const cache = createAsyncCache<string>(loader, {
                ttlMs: 1000,
                serveStaleOnError: true,
            })

            expect(await cache.get()).toBe("first")
            vi.advanceTimersByTime(1000)

            expect(await cache.get()).toBe("first")
            expect(await cache.get()).toBe("second")
            expect(loader).toHaveBeenCalledTimes(3)
        })

        test("It should load the value again after invalidate", async () => {
            let version = 0
            const cache = createAsyncCache(async () => ++version, { ttlMs: 1000 })

            expect(await cache.get()).toBe(1)
            cache.invalidate()
            expect(await cache.get()).toBe(2)
        })

        test("It should not serve a value forgotten by invalidate when the next load fails", async () => {
            const loader = vi.fn().mockResolvedValueOnce("first").mockRejectedValueOnce(new Error("unreachable"))
            const cache = createAsyncCache<string>(loader, {
                ttlMs: 1000,
                serveStaleOnError: true,
            })

            await cache.get()
            cache.invalidate()

            await expect(cache.get()).rejects.toThrow("unreachable")
        })

        test("It should not let a load started before invalidate fill the cache afterwards", async () => {
            const staleLoad = Promise.withResolvers<string>()
            const loader = vi.fn().mockReturnValueOnce(staleLoad.promise).mockResolvedValue("fresh")
            const cache = createAsyncCache<string>(loader, { ttlMs: 1000 })

            const staleGet = cache.get()
            cache.invalidate()

            // A call made after invalidate doesn't join the outdated load
            expect(await cache.get()).toBe("fresh")

            // The outdated load still resolves its own callers, without replacing the fresh value
            staleLoad.resolve("stale")
            expect(await staleGet).toBe("stale")
            expect(await cache.get()).toBe("fresh")
            expect(loader).toHaveBeenCalledTimes(2)
        })

        test("It should not let a load started before invalidate fill the cache when it ends first", async () => {
            const staleLoad = Promise.withResolvers<string>()
            const loader = vi.fn().mockReturnValueOnce(staleLoad.promise).mockResolvedValue("fresh")
            const cache = createAsyncCache<string>(loader, { ttlMs: 1000 })

            const staleGet = cache.get()
            cache.invalidate()
            staleLoad.resolve("stale")
            await staleGet

            expect(await cache.get()).toBe("fresh")
            expect(loader).toHaveBeenCalledTimes(2)
        })

        test("It should throw on a negative or NaN TTL", () => {
            expect(() => createAsyncCache(async () => 1, { ttlMs: -1 })).toThrow(RangeError)
            expect(() => createAsyncCache(async () => 1, { ttlMs: Number.NaN })).toThrow(RangeError)
        })
    })

    describe("createKeyedLock", () => {
        test("It should run the tasks of the same key one at a time, in call order", async () => {
            const withLock = createKeyedLock()
            const events: string[] = []

            /**
             * Records the start and the end of a task, around a short wait.
             * @param name The name of the task.
             * @returns A task to run under the lock.
             */
            const createTask = (name: string) => async () => {
                events.push(`${name}:start`)
                await new Promise(resolve => setTimeout(resolve, 5))
                events.push(`${name}:end`)

                return name
            }

            const results = await Promise.all([withLock("a", createTask("first")), withLock("a", createTask("second"))])

            expect(results).toEqual(["first", "second"])
            expect(events).toEqual(["first:start", "first:end", "second:start", "second:end"])
        })

        test("It should run the tasks of different keys concurrently", async () => {
            const withLock = createKeyedLock()
            const events: string[] = []
            const firstTaskGate = Promise.withResolvers<void>()

            const first = withLock("a", async () => {
                events.push("a:start")
                await firstTaskGate.promise
            })
            const second = withLock("b", () => {
                events.push("b:run")
            })

            await second
            expect(events).toEqual(["a:start", "b:run"])

            firstTaskGate.resolve()
            await first
        })

        test("It should reject with a failed task's error without blocking the next task", async () => {
            const withLock = createKeyedLock<number>()

            const failed = withLock(1, () => {
                throw new Error("task failed")
            })
            const next = withLock(1, () => "next")

            await expect(failed).rejects.toThrow("task failed")
            await expect(next).resolves.toBe("next")
        })
    })
})
