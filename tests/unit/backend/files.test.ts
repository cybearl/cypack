import { access, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { pathExists } from "@/backend/files"

vi.mock("node:fs/promises", async importOriginal => {
    const actual = await importOriginal<typeof import("node:fs/promises")>()

    return {
        ...actual,
        access: vi.fn(actual.access),
    }
})

describe("files", () => {
    let dir: string
    let filePath: string

    beforeEach(async () => {
        dir = await mkdtemp(path.join(tmpdir(), "cypack-files-"))
        filePath = path.join(dir, "file.txt")
        await writeFile(filePath, "content")
    })

    afterEach(async () => {
        await rm(dir, {
            recursive: true,
            force: true,
        })
    })

    describe("pathExists", () => {
        test("It should return true for an existing file or directory", async () => {
            expect(await pathExists(filePath)).toBe(true)
            expect(await pathExists(dir)).toBe(true)
        })

        test("It should accept a file URL", async () => {
            expect(await pathExists(pathToFileURL(filePath))).toBe(true)
        })

        test("It should return false for a missing path", async () => {
            expect(await pathExists(path.join(dir, "missing.txt"))).toBe(false)
            expect(await pathExists(path.join(dir, "missing", "file.txt"))).toBe(false)
        })

        test("It should return false for a path under a file", async () => {
            expect(await pathExists(path.join(filePath, "child.txt"))).toBe(false)
        })

        test("It should throw the errors that don't mean the path is missing", async () => {
            const permissionError = Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" })
            vi.mocked(access).mockRejectedValueOnce(permissionError)

            await expect(pathExists(filePath)).rejects.toBe(permissionError)
            await expect(pathExists(`${dir}\0file.txt`)).rejects.toMatchObject({ code: "ERR_INVALID_ARG_VALUE" })
        })
    })
})
