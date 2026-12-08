import type { PathLike } from "node:fs"
import { access } from "node:fs/promises"

/**
 * The error codes meaning that a path doesn't exist ("ENOTDIR" when one of its parents is a file).
 */
const MISSING_PATH_CODES = new Set(["ENOENT", "ENOTDIR"])

/**
 * Checks whether a path exists (a symbolic link being followed, so a broken one doesn't), any error other than
 * a missing path (e.g. a denied permission) being thrown, as the path's existence is then unknown.
 * @param path The path of the file or directory.
 * @returns Whether the path exists.
 */
export async function pathExists(path: PathLike): Promise<boolean> {
    try {
        await access(path)
        return true
    } catch (error) {
        if (MISSING_PATH_CODES.has((error as NodeJS.ErrnoException).code ?? "")) return false
        throw error
    }
}
