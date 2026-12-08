/**
 * The largest number of values a random range may hold, two 32-bit words giving 48 random bits.
 */
const MAX_RANGE_SIZE = 2 ** 48

/**
 * The buffer the random words are drawn into, reused across draws.
 */
const randomWords = new Uint32Array(2)

/**
 * Draws a uniformly distributed integer from 0 (inclusive) to `size` (exclusive) out of `crypto.getRandomValues`,
 * rejection sampling dropping the draws that would favor the lowest values.
 * @param size The number of possible values, from 1 to 2 ** 48.
 * @returns The integer.
 */
function randomBelow(size: number): number {
    // One 32-bit word covers most ranges, two (48 bits of them) cover the rest
    const drawSize = size <= 2 ** 32 ? 2 ** 32 : MAX_RANGE_SIZE

    // The largest multiple of "size" within the draw size, a draw at or above it is redrawn
    const limit = drawSize - (drawSize % size)

    let draw: number
    do {
        globalThis.crypto.getRandomValues(randomWords)
        draw = drawSize === 2 ** 32 ? randomWords[0] : (randomWords[0] & 0xffff) * 2 ** 32 + randomWords[1]
    } while (draw >= limit)

    return draw % size
}

/**
 * Picks a uniformly distributed random integer from `min` (inclusive) to `max` (exclusive), the same contract as
 * the `randomInt(min, max)` of "node:crypto", out of the `crypto.getRandomValues` available in browsers too.
 * @param min The lowest possible value, inclusive.
 * @param max The upper bound, exclusive, at most 2 ** 48 above `min`.
 * @returns The integer.
 */
export function randomInt(min: number, max: number): number {
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
        throw new TypeError(`The bounds must be safe integers, got ${min} and ${max}`)
    }

    if (max <= min) throw new RangeError(`The upper bound (${max}) must be greater than the lower one (${min})`)
    if (max - min > MAX_RANGE_SIZE) throw new RangeError(`The range must hold at most 2 ** 48 values, got ${max - min}`)

    return min + randomBelow(max - min)
}

/**
 * Picks distinct integers out of an inclusive range uniformly at random, every combination being equally likely.
 * @param lowest The lowest pickable value, inclusive.
 * @param highest The highest pickable value, inclusive.
 * @param amount How many distinct values to pick, from 0 to the size of the range.
 * @returns The picked values, in ascending order.
 */
export function pickDistinctIntegers(lowest: number, highest: number, amount: number): number[] {
    if (!Number.isSafeInteger(lowest) || !Number.isSafeInteger(highest) || !Number.isSafeInteger(amount)) {
        throw new TypeError(`The bounds and the amount must be safe integers, got ${lowest}, ${highest} and ${amount}`)
    }

    if (highest < lowest) throw new RangeError(`The highest value (${highest}) is below the lowest one (${lowest})`)

    const size = highest - lowest + 1
    if (size > MAX_RANGE_SIZE) throw new RangeError(`The range must hold at most 2 ** 48 values, got ${size}`)

    if (amount < 0 || amount > size) {
        throw new RangeError(`Cannot pick ${amount} distinct values out of the ${size} of the range`)
    }

    // A partial Fisher-Yates shuffle of the offsets [0, size), only the slots moved by a swap
    // being stored, so picking a few values out of a huge range needs no memory for the rest of it
    const movedOffsets = new Map<number, number>()
    const picked: number[] = []

    for (let index = 0; index < amount; index++) {
        const pick = index + randomBelow(size - index)

        picked.push(lowest + (movedOffsets.get(pick) ?? pick))
        movedOffsets.set(pick, movedOffsets.get(index) ?? index)
    }

    return picked.sort((a, b) => a - b)
}
