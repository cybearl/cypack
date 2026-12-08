import { beforeEach, describe, expect, test } from "vitest"
import { createFixedWindowLimiter, type FixedWindowLimiter } from "@/backend/rateLimit"

describe("rateLimit", () => {
    describe("createFixedWindowLimiter", () => {
        let time: number
        let limiter: FixedWindowLimiter

        beforeEach(() => {
            time = 1_000

            limiter = createFixedWindowLimiter({
                windowMs: 60_000,
                max: 3,
                now: () => time,
            })
        })

        test("It should allow hits up to the limit, then block them", () => {
            expect(limiter.hit("1.2.3.4")).toEqual({
                allowed: true,
                remaining: 2,
                retryAfterMs: 0,
            })

            expect(limiter.hit("1.2.3.4").remaining).toBe(1)
            expect(limiter.hit("1.2.3.4")).toEqual({
                allowed: true,
                remaining: 0,
                retryAfterMs: 0,
            })

            time += 10_000

            expect(limiter.hit("1.2.3.4")).toEqual({
                allowed: false,
                remaining: 0,
                retryAfterMs: 50_000,
            })
        })

        test("It should count each key apart", () => {
            for (let i = 0; i < 3; i++) limiter.hit("1.2.3.4")

            expect(limiter.hit("1.2.3.4").allowed).toBe(false)
            expect(limiter.hit("5.6.7.8").allowed).toBe(true)
        })

        test("It should check a key without recording a hit", () => {
            expect(limiter.check("1.2.3.4")).toEqual({
                allowed: true,
                remaining: 3,
                retryAfterMs: 0,
            })

            limiter.hit("1.2.3.4")
            limiter.hit("1.2.3.4")

            expect(limiter.check("1.2.3.4").remaining).toBe(1)
            expect(limiter.check("1.2.3.4").remaining).toBe(1)

            limiter.hit("1.2.3.4")

            expect(limiter.check("1.2.3.4")).toEqual({
                allowed: false,
                remaining: 0,
                retryAfterMs: 60_000,
            })
        })

        test("It should start a new window once the current one ends", () => {
            for (let i = 0; i < 4; i++) limiter.hit("1.2.3.4")

            time += 59_999
            expect(limiter.check("1.2.3.4").allowed).toBe(false)

            time += 1
            expect(limiter.check("1.2.3.4").remaining).toBe(3)
            expect(limiter.hit("1.2.3.4").remaining).toBe(2)
        })

        test("It should forget the keys whose window ended, even if they're never hit again", () => {
            for (let i = 0; i < 1_000; i++) limiter.hit(`10.0.0.${i}`)
            expect(limiter.size).toBe(1_000)

            time += 30_000
            limiter.hit("1.2.3.4")

            time += 30_000
            expect(limiter.size).toBe(1)
        })

        test("It should keep forgetting keys in order once a key's window restarts", () => {
            limiter.hit("a")

            time += 10_000
            limiter.hit("b")

            // The window of "a" restarts, moving it behind "b", whose window then ends first
            time += 50_000
            limiter.hit("a")

            time += 10_000
            expect(limiter.size).toBe(1)
            expect(limiter.check("a").remaining).toBe(2)
        })

        test("It should support a preview-gate flow, recording only failed attempts", () => {
            /**
             * Checks whether an IP is locked out, the way the preview gate does before checking its password.
             * @param ip The IP.
             * @returns Whether the IP is locked out.
             */
            const isLockedOut = (ip: string) => !limiter.check(ip).allowed

            for (let i = 0; i < 3; i++) {
                expect(isLockedOut("1.2.3.4")).toBe(false)
                limiter.hit("1.2.3.4")
            }

            expect(isLockedOut("1.2.3.4")).toBe(true)
        })

        test("It should default to a monotonic clock", () => {
            const defaultLimiter = createFixedWindowLimiter({
                windowMs: 60_000,
                max: 1,
            })

            expect(defaultLimiter.hit("1.2.3.4").allowed).toBe(true)

            const blockedResult = defaultLimiter.hit("1.2.3.4")
            expect(blockedResult.allowed).toBe(false)
            expect(blockedResult.retryAfterMs).toBeGreaterThan(0)
            expect(blockedResult.retryAfterMs).toBeLessThanOrEqual(60_000)
        })

        test("It should reject an invalid window or limit", () => {
            expect(() => createFixedWindowLimiter({ windowMs: 0, max: 1 })).toThrow(RangeError)
            expect(() => createFixedWindowLimiter({ windowMs: Number.NaN, max: 1 })).toThrow(RangeError)
            expect(() => createFixedWindowLimiter({ windowMs: 1_000, max: 0 })).toThrow(RangeError)
            expect(() => createFixedWindowLimiter({ windowMs: 1_000, max: 1.5 })).toThrow(RangeError)
        })
    })
})
