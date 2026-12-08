import { readFileSync, rmSync, writeFileSync } from "node:fs"
import copyfiles from "copyfiles"
import { defineConfig, type Format, type Options } from "tsup"

// Delete dist folder before building
try {
    rmSync("./dist", { recursive: true, force: true })
} catch (_) {
    // Do nothing
}

/**
 * Common configuration for all builds.
 */
const commonConfig: Options = {
    format: "esm" as Format,
    sourcemap: true,
    dts: true,
    shims: true,
    treeshake: true,
    minify: true,

    /**
     * Note: Clean up is disabled because it causes some DTS files to be deleted during build.
     */
    clean: false,
}

/**
 * Builds the config of an entry that only runs on Node.js (or in Electron), its peer dependencies stay external.
 * @param entry The path of the entry file.
 * @returns The entry's config.
 */
function nodeEntryConfig(entry: string): Options {
    return {
        ...commonConfig,
        entry: [entry],
        platform: "node",
        target: "node20",
    }
}

export default defineConfig([
    // Node.js-only configs (backend, optional integrations)
    nodeEntryConfig("src/backend.ts"),
    nodeEntryConfig("src/drizzle.ts"),
    nodeEntryConfig("src/electron.ts"),
    nodeEntryConfig("src/electronPreload.ts"),
    nodeEntryConfig("src/logger.ts"),
    nodeEntryConfig("src/mail.ts"),
    nodeEntryConfig("src/next.ts"),
    nodeEntryConfig("src/trpc.ts"),

    // React configs, client code marked as such for the App Router
    {
        ...commonConfig,
        entry: ["src/nextClient.ts"],
        platform: "browser",
        target: "esnext",
        banner: { js: '"use client"' },

        // Rollup's tree shaking strips module-level directives such as "use client", esbuild's keeps them
        treeshake: false,
    },
    {
        ...commonConfig,
        entry: ["src/react.ts"],
        platform: "browser",
        target: "esnext",
        banner: { js: '"use client"' },

        // Rollup's tree shaking strips module-level directives such as "use client", esbuild's keeps them
        treeshake: false,
    },

    // SWR config, used both while rendering on the server and in the browser
    {
        ...commonConfig,
        entry: ["src/swr.ts"],
        platform: "neutral",
        target: "esnext",
    },

    // Frontend-specific config
    {
        ...commonConfig,
        entry: ["src/frontend.ts"],
        platform: "browser",
        target: "esnext",
    },

    // Main entry config
    {
        ...commonConfig,
        entry: ["src/index.ts"],
        platform: "neutral",
        target: "esnext",
        external: ["*"], // Main entry should not have any dependencies
        async onSuccess() {
            console.info("\nIncluding miscellaneous files to dist:")

            // The native Rollup binaries are only optional dependencies so that CI installs work,
            // the published package must not make every consumer install them
            const packageJson = JSON.parse(readFileSync("./package.json", "utf-8"))
            delete packageJson.optionalDependencies
            writeFileSync("./dist/package.json", `${JSON.stringify(packageJson, null, 4)}\n`)
            console.info("> Copied package.json to dist, without its optional dependencies")

            copyfiles(["./README.md", "./dist"], () => null)
            console.info("> Copied README.md to dist")

            copyfiles(["./LICENSE", "./dist"], () => null)
            console.info("> Copied LICENSE to dist")

            console.info("> Copied all config files\n")
        },
    },
])
