import { afterEach, describe, expect, test, vi } from "vitest"
import { pickDistinctIntegers, randomInt } from "@/main/random"

/**
 * Makes each call of `crypto.getRandomValues` fill its buffer with the next given words, zeros completing it.
 * @param draws The words written by each call, in order.
 */
function mockRandomDraws(draws: number[][]) {
    const queue = [...draws]

    vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation(array => {
        const buffer = array as Uint32Array
        buffer.fill(0)
        buffer.set(queue.shift() ?? [])

        return array
    })
}

/**
 * Counts how many times each result comes out of a number of draws.
 * @param draws The number of draws.
 * @param draw The function drawing a result.
 * @returns The count of each result.
 */
function countDraws(draws: number, draw: () => string | number): Map<string | number, number> {
    const counts = new Map<string | number, number>()
    for (let index = 0; index < draws; index++) {
        const result = draw()
        counts.set(result, (counts.get(result) ?? 0) + 1)
    }

    return counts
}

describe("random", () => {
    afterEach(() => {
        vi.restoreAllMocks()
    })

    describe("randomInt", () => {
        test("It should return integers from min, inclusive, to max, exclusive", () => {
            const counts = countDraws(1000, () => randomInt(-2, 2))

            expect([...counts.keys()].sort()).toEqual([-1, -2, 0, 1])
        })

        test("It should return min when the range holds a single value", () => {
            expect(randomInt(7, 8)).toBe(7)
        })

        test("It should draw from crypto.getRandomValues", () => {
            mockRandomDraws([[5]])

            expect(randomInt(10, 20)).toBe(15)
        })

        test("It should redraw a word that would bias the result instead of folding it", () => {
            // 2 ** 32 % 3 is 1, so the highest word is the one value that would favor 0
            mockRandomDraws([[2 ** 32 - 1], [5]])

            expect(randomInt(0, 3)).toBe(2)
            expect(globalThis.crypto.getRandomValues).toHaveBeenCalledTimes(2)
        })

        test("It should combine two words for ranges above 2 ** 32 values", () => {
            mockRandomDraws([[1, 2]])

            expect(randomInt(0, 2 ** 40)).toBe(2 ** 32 + 2)
        })

        test("It should accept a range of up to 2 ** 48 values", () => {
            const value = randomInt(-(2 ** 47), 2 ** 47)

            expect(Number.isSafeInteger(value)).toBe(true)
            expect(value).toBeGreaterThanOrEqual(-(2 ** 47))
            expect(value).toBeLessThan(2 ** 47)
        })

        test("It should spread the draws evenly", () => {
            const counts = countDraws(30_000, () => randomInt(0, 6))

            // 5000 expected per value, the standard deviation being about 65
            for (let value = 0; value < 6; value++) {
                expect(counts.get(value)).toBeGreaterThan(4500)
                expect(counts.get(value)).toBeLessThan(5500)
            }
        })

        test("It should throw a TypeError for bounds that aren't safe integers", () => {
            expect(() => randomInt(0.5, 10)).toThrow(TypeError)
            expect(() => randomInt(0, Number.NaN)).toThrow(TypeError)
            expect(() => randomInt(0, Number.POSITIVE_INFINITY)).toThrow(TypeError)
            expect(() => randomInt(0, 2 ** 53)).toThrow(TypeError)
        })

        test("It should throw a RangeError when max isn't above min", () => {
            expect(() => randomInt(5, 5)).toThrow(RangeError)
            expect(() => randomInt(5, 1)).toThrow(RangeError)
        })

        test("It should throw a RangeError for a range of more than 2 ** 48 values", () => {
            expect(() => randomInt(0, 2 ** 48 + 1)).toThrow(RangeError)
        })
    })

    describe("pickDistinctIntegers", () => {
        test("It should pick the given amount of distinct integers within the bounds, in ascending order", () => {
            for (let run = 0; run < 100; run++) {
                const picked = pickDistinctIntegers(1, 50, 6)

                expect(picked).toHaveLength(6)
                expect(new Set(picked).size).toBe(6)
                expect(picked).toEqual([...picked].sort((a, b) => a - b))
                expect(picked.every(value => Number.isInteger(value) && value >= 1 && value <= 50)).toBe(true)
            }
        })

        test("It should pick every value when the amount is the size of the range", () => {
            expect(pickDistinctIntegers(-3, 3, 7)).toEqual([-3, -2, -1, 0, 1, 2, 3])
        })

        test("It should pick nothing for an amount of 0", () => {
            expect(pickDistinctIntegers(1, 10, 0)).toEqual([])
        })

        test("It should pick the only value of a single-value range", () => {
            expect(pickDistinctIntegers(4, 4, 1)).toEqual([4])
        })

        test("It should pick out of a huge range without allocating it", () => {
            const picked = pickDistinctIntegers(1, 2 ** 40, 5)

            expect(new Set(picked).size).toBe(5)
            expect(picked.every(value => value >= 1 && value <= 2 ** 40)).toBe(true)
        })

        test("It should make every combination equally likely", () => {
            const counts = countDraws(12_000, () => pickDistinctIntegers(1, 4, 2).join(","))

            // 6 combinations, 2000 expected each, the standard deviation being about 41
            expect(counts.size).toBe(6)

            for (const count of counts.values()) {
                expect(count).toBeGreaterThan(1700)
                expect(count).toBeLessThan(2300)
            }
        })

        test("It should throw a TypeError for arguments that aren't safe integers", () => {
            expect(() => pickDistinctIntegers(1.5, 10, 2)).toThrow(TypeError)
            expect(() => pickDistinctIntegers(1, Number.NaN, 2)).toThrow(TypeError)
            expect(() => pickDistinctIntegers(1, 10, 2.5)).toThrow(TypeError)
        })

        test("It should throw a RangeError when highest is below lowest", () => {
            expect(() => pickDistinctIntegers(10, 1, 2)).toThrow(RangeError)
        })

        test("It should throw a RangeError for an amount out of the range", () => {
            expect(() => pickDistinctIntegers(1, 5, 6)).toThrow(RangeError)
            expect(() => pickDistinctIntegers(1, 5, -1)).toThrow(RangeError)
        })

        test("It should throw a RangeError for a range of more than 2 ** 48 values", () => {
            expect(() => pickDistinctIntegers(0, 2 ** 48, 1)).toThrow(RangeError)
        })
    })
})
