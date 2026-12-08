import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import path from "node:path"

/**
 * The options of a `JsonStore`.
 */
export type JsonStoreOptions<T extends object> = {
    /**
     * The absolute path of the JSON file, or a function returning it, called once on the first read
     * or write (e.g. so that an Electron app can rely on `app.getPath` from a module-level store).
     */
    filePath: string | (() => string)

    /**
     * The value used while the file doesn't exist yet, or once a corrupt file has been set aside.
     */
    defaults: T

    /**
     * Turns the parsed file, which may be partial or outdated, into a complete value
     * (optional, defaults to a shallow merge of the file over the defaults).
     */
    normalize?: (partial: Partial<T>) => T

    /**
     * Called when the file isn't a valid JSON object, after it has been renamed to `backupPath`
     * and the defaults loaded in its place (optional).
     */
    onCorrupt?: (backupPath: string, error: unknown) => void

    /**
     * The number of spaces to indent the file with (optional, defaults to 4).
     */
    indent?: number
}

/**
 * A per-process counter giving each atomic write its own temporary file.
 */
let tempFileCounter = 0

/**
 * Reads and parses a JSON file, ignoring a leading byte order mark (as some Windows editors write one).
 * @param filePath The path of the JSON file.
 * @returns The parsed content, which is not validated against `T`.
 */
export async function readJsonFile<T = unknown>(filePath: string): Promise<T> {
    const content = await readFile(filePath, "utf-8")

    try {
        return JSON.parse(content.charCodeAt(0) === 0xfeff ? content.slice(1) : content) as T
    } catch (error) {
        throw new SyntaxError(`Invalid JSON in "${filePath}": ${(error as Error).message}`, { cause: error })
    }
}

/**
 * Writes a value to a JSON file atomically: it is written and flushed to a temporary file next to it,
 * which then replaces the file, so a crash mid-write cannot leave a truncated file behind.
 * Missing parent directories are created.
 * @param filePath The path of the JSON file.
 * @param value The value to write.
 * @param indent The number of spaces to indent the file with (optional, defaults to 4).
 */
export async function writeJsonAtomic(filePath: string, value: unknown, indent = 4): Promise<void> {
    const tempPath = `${filePath}.${process.pid}.${tempFileCounter++}.tmp`

    await mkdir(path.dirname(filePath), { recursive: true })

    try {
        await writeFile(tempPath, JSON.stringify(value, null, indent), { encoding: "utf-8", flush: true })
        await rename(tempPath, filePath)
    } catch (error) {
        // Leave no orphaned temporary file behind
        await rm(tempPath, { force: true })
        throw error
    }
}

/**
 * A persistent store backed by one JSON file, cached in memory after the first read, whose updates
 * run one at a time through a write lock (keep a single instance per file, as instances don't share it).
 */
export default class JsonStore<T extends object> {
    /**
     * The options this store was created with.
     */
    private _options: JsonStoreOptions<T>

    /**
     * The resolved path of the file, set on the first read or write.
     */
    private _filePath: string | null = null

    /**
     * The in-memory value, loaded on first access so repeated reads don't hit the disk.
     */
    private _cache: T | null = null

    /**
     * The pending first load, shared so that concurrent first reads only read the file once.
     */
    private _loading: Promise<T> | null = null

    /**
     * The write chain, every update is tacked onto it so updates run one at a time.
     */
    private _updateLock: Promise<unknown> = Promise.resolve()

    /**
     * Creates the store, nothing touches the disk until the first read or update.
     * @param options The options of the store.
     */
    constructor(options: JsonStoreOptions<T>) {
        this._options = options
    }

    /**
     * Resolves the path of the file, calling the `filePath` function only once.
     * @returns The path of the file.
     */
    private _getFilePath(): string {
        if (this._filePath === null) {
            this._filePath =
                typeof this._options.filePath === "function" ? this._options.filePath() : this._options.filePath
        }

        return this._filePath
    }

    /**
     * Turns the parsed file into a complete value, with the `normalize` option or a shallow merge.
     * @param partial The parsed file.
     * @returns The complete value.
     */
    private _normalize(partial: Partial<T>): T {
        if (this._options.normalize) return this._options.normalize(partial)
        return { ...structuredClone(this._options.defaults), ...partial }
    }

    /**
     * Renames a corrupt file aside so the next update cannot overwrite it, then falls back to the defaults.
     * @param filePath The path of the corrupt file.
     * @param error Why the file is considered corrupt.
     * @returns The defaults.
     */
    private async _setAsideCorruptFile(filePath: string, error: unknown): Promise<T> {
        const backupPath = `${filePath}.corrupt-${Date.now()}`

        await rename(filePath, backupPath)
        this._options.onCorrupt?.(backupPath, error)

        return structuredClone(this._options.defaults)
    }

    /**
     * Reads the file, falling back to the defaults when it doesn't exist or is corrupt (set aside first),
     * any other read error (e.g. permissions) is thrown so that the file never gets overwritten.
     * @returns The loaded value.
     */
    private async _readFromDisk(): Promise<T> {
        const filePath = this._getFilePath()

        let parsed: unknown
        try {
            parsed = await readJsonFile(filePath)
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") return structuredClone(this._options.defaults)

            // Any other failure says nothing about the content, loading the defaults here
            // would get a perfectly valid file overwritten by the next update
            if (!(error instanceof SyntaxError)) throw error

            return this._setAsideCorruptFile(filePath, error)
        }

        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
            return this._setAsideCorruptFile(filePath, new TypeError(`Expected a JSON object in "${filePath}"`))
        }

        return this._normalize(parsed as Partial<T>)
    }

    /**
     * Loads the file into the cache once, a failed load is retried on the next access.
     * @returns The loaded value (not a copy).
     */
    private _load(): Promise<T> {
        if (!this._loading) {
            this._loading = this._readFromDisk().then(value => {
                this._cache = value
                return value
            })

            this._loading.catch(() => {
                this._loading = null
            })
        }

        return this._loading
    }

    /**
     * Returns a copy of the current value, loading the file on first access.
     * @returns The current value.
     */
    async get(): Promise<T> {
        return structuredClone(this._cache ?? (await this._load()))
    }

    /**
     * Returns a copy of the cached value without touching the disk (e.g. for a synchronous bridge),
     * `get` must have been awaited at least once beforehand, otherwise the defaults are returned.
     * @returns The cached value, or the defaults when nothing is loaded yet.
     */
    getCached(): T {
        return structuredClone(this._cache ?? this._options.defaults)
    }

    /**
     * Applies a mutation to a copy of the current value, saves it, then updates the cache,
     * a failed update leaves both the file and the cache as they were.
     * @param mutator A function that mutates the draft in place, or returns a replacement value.
     * @returns A copy of the updated value.
     */
    // biome-ignore lint/suspicious/noConfusingVoidType: Lets a mutator without a return statement type-check
    update(mutator: (value: T) => T | void): Promise<T> {
        const run = this._updateLock.then(async () => {
            const draft = structuredClone(this._cache ?? (await this._load()))
            const result = mutator(draft) ?? draft

            await writeJsonAtomic(this._getFilePath(), result, this._options.indent)
            this._cache = result

            return structuredClone(result)
        })

        // Keep the chain alive even if this update fails
        this._updateLock = run.catch(() => undefined)

        return run
    }
}
