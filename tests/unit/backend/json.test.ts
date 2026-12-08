import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import JsonStore, { readJsonFile, writeJsonAtomic } from "@/backend/json"

type Settings = {
    theme: string
    count: number
    tags: string[]
}

const DEFAULTS: Settings = {
    theme: "light",
    count: 0,
    tags: [],
}

describe("json", () => {
    let dir: string
    let filePath: string

    beforeEach(async () => {
        dir = await mkdtemp(path.join(tmpdir(), "cypack-json-"))
        filePath = path.join(dir, "settings.json")
    })

    afterEach(async () => {
        await rm(dir, { recursive: true, force: true })
    })

    describe("readJsonFile", () => {
        test("It should parse a JSON file", async () => {
            await writeFile(filePath, '{"a":1}')
            expect(await readJsonFile(filePath)).toEqual({ a: 1 })
        })

        test("It should ignore a leading byte order mark", async () => {
            await writeFile(filePath, '﻿{"a":1}')
            expect(await readJsonFile(filePath)).toEqual({ a: 1 })
        })

        test("It should name the file in the error of an invalid JSON", async () => {
            await writeFile(filePath, "{ not json")
            await expect(readJsonFile(filePath)).rejects.toThrow(SyntaxError)
            await expect(readJsonFile(filePath)).rejects.toThrow(filePath)
        })

        test("It should keep the code of a file system error", async () => {
            await expect(readJsonFile(filePath)).rejects.toMatchObject({ code: "ENOENT" })
        })
    })

    describe("writeJsonAtomic", () => {
        test("It should write the value with 4-space indentation by default", async () => {
            await writeJsonAtomic(filePath, { a: 1 })
            expect(await readFile(filePath, "utf-8")).toBe('{\n    "a": 1\n}')
        })

        test("It should create the missing parent directories", async () => {
            const nestedPath = path.join(dir, "a", "b", "settings.json")
            await writeJsonAtomic(nestedPath, { a: 1 })
            expect(await readJsonFile(nestedPath)).toEqual({ a: 1 })
        })

        test("It should replace an existing file and leave no temporary file behind", async () => {
            await writeJsonAtomic(filePath, { a: 1 })
            await writeJsonAtomic(filePath, { a: 2 })

            expect(await readJsonFile(filePath)).toEqual({ a: 2 })
            expect(await readdir(dir)).toEqual(["settings.json"])
        })

        test("It should leave no temporary file behind when the write fails", async () => {
            await expect(writeJsonAtomic(filePath, { n: BigInt(1) })).rejects.toThrow()
            expect(await readdir(dir)).toEqual([])
        })
    })

    describe("JsonStore", () => {
        test("It should return the defaults without creating the file when it doesn't exist", async () => {
            const store = new JsonStore({ filePath, defaults: DEFAULTS })

            expect(await store.get()).toEqual(DEFAULTS)
            expect(await readdir(dir)).toEqual([])
        })

        test("It should persist updates to the file", async () => {
            const store = new JsonStore({ filePath, defaults: DEFAULTS })
            await store.update(value => {
                value.count = 3
            })

            expect(await readJsonFile(filePath)).toEqual({ ...DEFAULTS, count: 3 })
            expect(await new JsonStore({ filePath, defaults: DEFAULTS }).get()).toEqual({ ...DEFAULTS, count: 3 })
        })

        test("It should accept a replacement value returned by the mutator", async () => {
            const store = new JsonStore({ filePath, defaults: DEFAULTS })
            const replacement: Settings = {
                theme: "dark",
                count: 1,
                tags: ["a"],
            }
            const updated = await store.update(() => replacement)

            expect(updated).toEqual(replacement)
            expect(await readJsonFile(filePath)).toEqual(updated)
        })

        test("It should shallow merge the file over the defaults without a normalizer", async () => {
            await writeFile(filePath, '{"theme":"dark"}')
            const store = new JsonStore({ filePath, defaults: DEFAULTS })

            expect(await store.get()).toEqual({ ...DEFAULTS, theme: "dark" })
        })

        test("It should run the normalizer on the parsed file", async () => {
            await writeFile(filePath, '{"count":"7"}')
            const store = new JsonStore<Settings>({
                filePath,
                defaults: DEFAULTS,
                normalize: partial => ({ ...DEFAULTS, count: Number(partial.count) }),
            })

            expect((await store.get()).count).toBe(7)
        })

        test("It should run concurrent updates one at a time", async () => {
            const store = new JsonStore({ filePath, defaults: DEFAULTS })

            await Promise.all(
                Array.from({ length: 20 }, () =>
                    store.update(value => {
                        value.count++
                    }),
                ),
            )

            expect((await store.get()).count).toBe(20)
            expect(await readJsonFile(filePath)).toMatchObject({ count: 20 })
        })

        test("It should keep running updates after one fails, leaving the value as it was", async () => {
            const store = new JsonStore({ filePath, defaults: DEFAULTS })

            const failed = store.update(value => {
                value.count = 99
                throw new Error("nope")
            })
            const next = store.update(value => {
                value.count++
            })

            await expect(failed).rejects.toThrow("nope")
            expect((await next).count).toBe(1)
        })

        test("It should hand out copies that cannot bypass an update", async () => {
            const store = new JsonStore({ filePath, defaults: DEFAULTS })

            const value = await store.get()
            value.tags.push("leaked")
            store.getCached().tags.push("leaked")
            ;(await store.update(() => undefined)).tags.push("leaked")

            expect((await store.get()).tags).toEqual([])
            expect(DEFAULTS.tags).toEqual([])
        })

        test("It should return the defaults from getCached until the file is loaded", async () => {
            await writeFile(filePath, '{"theme":"dark"}')
            const store = new JsonStore({ filePath, defaults: DEFAULTS })

            expect(store.getCached().theme).toBe("light")
            await store.get()
            expect(store.getCached().theme).toBe("dark")
        })

        test("It should resolve a filePath function once, on first access", async () => {
            const resolveFilePath = vi.fn(() => filePath)
            const store = new JsonStore({ filePath: resolveFilePath, defaults: DEFAULTS })

            expect(resolveFilePath).not.toHaveBeenCalled()
            await store.update(value => {
                value.count = 1
            })
            await store.update(value => {
                value.count = 2
            })

            expect(resolveFilePath).toHaveBeenCalledTimes(1)
        })

        test("It should set an invalid JSON file aside instead of overwriting it", async () => {
            await writeFile(filePath, '{ "theme": "dark", ')
            const onCorrupt = vi.fn()
            const store = new JsonStore({
                filePath,
                defaults: DEFAULTS,
                onCorrupt,
            })

            expect(await store.get()).toEqual(DEFAULTS)
            expect(onCorrupt).toHaveBeenCalledTimes(1)

            const [backupPath, error] = onCorrupt.mock.calls[0] as [string, unknown]
            expect(error).toBeInstanceOf(SyntaxError)
            expect(await readFile(backupPath, "utf-8")).toBe('{ "theme": "dark", ')

            await store.update(value => {
                value.count = 1
            })
            expect(await readFile(backupPath, "utf-8")).toBe('{ "theme": "dark", ')
        })

        test("It should treat a JSON value other than an object as corrupt", async () => {
            await writeFile(filePath, "[1, 2]")
            const onCorrupt = vi.fn()
            const store = new JsonStore({
                filePath,
                defaults: DEFAULTS,
                onCorrupt,
            })

            expect(await store.get()).toEqual(DEFAULTS)
            expect(onCorrupt.mock.calls[0]?.[1]).toBeInstanceOf(TypeError)
        })

        test("It should set a corrupt file aside only once for concurrent first reads", async () => {
            await writeFile(filePath, "{ not json")
            const onCorrupt = vi.fn()
            const store = new JsonStore({
                filePath,
                defaults: DEFAULTS,
                onCorrupt,
            })

            expect(await Promise.all([store.get(), store.get(), store.get()])).toEqual([DEFAULTS, DEFAULTS, DEFAULTS])
            expect(onCorrupt).toHaveBeenCalledTimes(1)
            expect((await readdir(dir)).filter(name => name.includes(".corrupt-"))).toHaveLength(1)
        })

        test("It should throw other read errors without touching the path, and retry on the next access", async () => {
            // A directory where the file should be makes the read fail without the file being corrupt
            await mkdir(filePath)
            const store = new JsonStore({ filePath, defaults: DEFAULTS })

            await expect(store.get()).rejects.toMatchObject({ code: expect.any(String) })
            await expect(store.update(value => value)).rejects.toThrow()
            expect(await readdir(dir)).toEqual(["settings.json"])

            await rm(filePath, { recursive: true })
            await writeFile(filePath, '{"theme":"dark"}')
            expect((await store.get()).theme).toBe("dark")
        })
    })
})
