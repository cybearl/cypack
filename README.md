<p align="center">
  <br />
  <a href="https://cybearl.com" target="_blank"><img width="100px" src="https://cybearl.com/_next/image?url=%2Fassets%2Fimages%2Flogo%2Foriginal.webp&w=128&q=75" /></a>
  <h2 align="center">@cybearl/cypack</h2>
  <p align="center">A set of general utilities for Cybearl projects.</p>
</p>

This package provides a centralized set of utilities for Cybearl projects. It is designed to work in both client and server environments and is split into entry points to keep each environment's footprint minimal, the integrations with a library (Next.js, Electron, Drizzle, tRPC, Nodemailer, SWR) live in their own entry point, with that library as an optional peer dependency.

Integration into your project
-----------------------------
#### 0. Install the package
```bash
# With npm
npm install @cybearl/cypack

# With yarn
yarn add @cybearl/cypack
```

Categories and utilities
------------------------
The package is divided into these modules:
- `@cybearl/cypack`: Universal utilities usable in both browser and Node.js.
- `@cybearl/cypack/backend`: Node.js-only utilities (server, API routes, etc.).
- `@cybearl/cypack/logger`: The pino-based server logger (Node.js only).
- `@cybearl/cypack/frontend`: Browser-side utilities (React, Next.js client components, etc.).

And these integrations, each requiring its library to be installed:
- `@cybearl/cypack/next`: Next.js utilities (`next`, `react`).
- `@cybearl/cypack/next/client`: Next.js client utilities (`next`, `react`).
- `@cybearl/cypack/react`: React hooks (`react`).
- `@cybearl/cypack/electron`: Electron main process utilities (`electron`).
- `@cybearl/cypack/electron/preload`: Electron preload utilities (`electron`).
- `@cybearl/cypack/drizzle`: Drizzle database utilities (`drizzle-orm`, `drizzle-kit`, `pg`).
- `@cybearl/cypack/trpc`: tRPC session and procedure utilities (`@trpc/server`).
- `@cybearl/cypack/mail`: Email utilities (`nodemailer`).
- `@cybearl/cypack/swr`: SWR utilities (`swr`, `superjson`).

Backend utilities
-----------------
#### Benchmark utilities
- `Bench`: A class that provides a simple way to benchmark functions, printing its results through `nextLogger` or any logger passed to it (e.g. `new Bench(256, serverLogger)`).

#### Crypto
Note that these are stored inside a `crypto` object exported from the package.
- `aes256Gcm` (AES-256-GCM symmetric encryption):
  - `encrypt`: Encrypts data using AES-256-GCM symmetric encryption.
  - `decrypt`: Decrypts data using AES-256-GCM symmetric encryption.
  - `decryptPayload`: Decrypts a payload containing the initialization vector, ciphertext, and authentication tag.

#### CyBuffer
- `CyBuffer`: Extends `Uint8Array` with additional methods to read and write typed data.

#### Cybearl General API System
- `generateCGASStatus`: Generates a CGAS status object.

#### Headers utilities
Contains utilities to convert between Node.js and Web API header formats.
- `convertNodeHeadersToWebHeaders`: Converts Node.js `IncomingHttpHeaders` to the Web API `Headers` format.

#### File utilities
- `pathExists`: Checks whether a path exists, `false` only when it's missing (`ENOENT`, `ENOTDIR`), any other error (e.g. permissions) being thrown.

#### Host utilities
- `getHostname`: Returns the name of the host on which the application is running.

#### JSON file utilities
- `JsonStore`: A persistent store backed by one JSON file, cached in memory, whose updates run one at a time through a write lock and are written atomically:
  ```typescript
  const settingsStore = new JsonStore<Settings>({
      filePath: () => path.join(app.getPath("userData"), "settings.json"),
      defaults: DEFAULT_SETTINGS,
      normalize: partial => ({ ...DEFAULT_SETTINGS, ...partial }),
      onCorrupt: backupPath => serverLogger.warn(`Unreadable settings moved to ${backupPath}`),
  })

  const settings = await settingsStore.get()
  await settingsStore.update(settings => {
      settings.theme = "dark"
  })
  ```
  - `filePath` can be a function, called once on the first read or write.
  - `normalize` turns a partial or outdated file into a complete value (defaults to a shallow merge over `defaults`).
  - A missing file loads the defaults, an unparsable one (or one that isn't a JSON object) is renamed to `<file>.corrupt-<timestamp>` and reported through `onCorrupt` instead of being overwritten, and any other read error is thrown.
  - `get`, `getCached` and `update` return copies, mutating them never bypasses `update`, keep a single instance per file.
- `readJsonFile`: Reads and parses a JSON file, ignoring a leading byte order mark, with the file path in parse errors.
- `writeJsonAtomic`: Writes a value to a JSON file through a flushed temporary file and a rename, creating missing parent directories.

#### Rate limiting
- `createFixedWindowLimiter({ windowMs, max, now? })`: An in-memory fixed-window rate limiter, whose keys (e.g. IP addresses) are forgotten once their window ends:
  - `.hit(key)`: Records a hit, returning `{ allowed, remaining, retryAfterMs }`.
  - `.check(key)`: The same, without recording a hit.
  - `.size`: The number of keys tracked.

#### Token utilities
- `safeCompare`: Compares a received secret with the expected one in constant time (both hashed first, so the length doesn't leak), `false` for an empty expected secret or a received value that isn't a string.
- `extractBearerToken`: Extracts the token of an `Authorization: Bearer <token>` header.

Frontend utilities
------------------
#### Cybearl General API System
- `getCGASStatus`: Returns the current CGAS status of the application.
- `fallbackCGASStatus`: The fallback CGAS status used when the CGAS API is unavailable.

#### Storage utilities
`localStorage` helpers that never throw, on the server or when the storage is blocked or full.
- `readStorage(key, parse)`: Reads a JSON value validated by `parse`, `undefined` when it's missing or invalid.
- `writeStorage(key, value)`: Writes a value as JSON (`undefined` removes the key), returning whether it was written.
- `parseFiniteNumber`: A strict `parse` function only accepting finite numbers (`"1.5"` -> `1.5`, `"12abc"` -> `undefined`).
- `getRecentItems(key, parse)`: Reads a most-recent-first list, without the items `parse` rejects.
- `pushRecentItem(key, item, { parse, maxCount })`: Moves or adds an item to the front of such a list, trimmed to `maxCount`, returning the list.

#### Styling utilities
Contains utilities for Tailwind CSS class merging and CSS value conversion.
- `cn`: Merges Tailwind CSS class names without style conflicts (wraps `clsx` + `tailwind-merge`).
- `convertCssDelayToMs`: Converts a CSS delay string (e.g., `"1s"`, `"500ms"`) or a plain number to milliseconds.

#### URL utilities
- `addParamsToUrl`: Adds query parameters to a URL, skipping null/undefined values.
- `currentUrlOrigin`: The current URL origin, or `null` if unavailable (e.g., during SSR).

Main utilities
--------------
#### Async utilities
- `sleep`: Waits for a number of milliseconds.
- `getBackoffDelay(attempt, baseMs, maxMs)`: Computes an exponential backoff delay, `baseMs * 2 ** (attempt - 1)` (attempts starting at 1), capped at `maxMs`.
- `mapWithConcurrency(items, limit, mapper)`: Maps items through an async function, at most `limit` at once, the results in input order, the first rejection stopping new items (a `limit` below 1 rejects with a `RangeError`).
- `createAsyncCache(loader, { ttlMs, serveStaleOnError? })`: Caches the value of an async loader for `ttlMs` behind `get` and `invalidate`, concurrent callers sharing a single load, `serveStaleOnError` serving the last value when a refresh fails.
- `createKeyedLock()`: Creates a `withLock(key, task)` function running the tasks of a same key one at a time, in call order (a failed task not blocking the next one), the tasks of different keys running concurrently.

#### Check utilities
- `isClient`: Returns `true` when running in a browser environment.
- `isServer`: Returns `true` when running in a Node.js environment.
- `arrayEqual`: Compares two arrays for shallow equality.

#### Constants
- `CyCONSTANTS`: Shared constants used across Cybearl projects:
  - Security: `HASH_SALT_ROUNDS`.
  - User fields: `(MIN|MAX)_USERNAME_LENGTH`, `(MIN|MAX)_PASSWORD_LENGTH`, `MAX_NAME_LENGTH`, etc.
  - Validation: `USERNAME_REGEX`, `SLUG_REGEX`.
  - Image sizes: `IMG_SIZES_(HIGH|MEDIUM|BASE|LOW)_QUALITY`.

#### Cookie utilities
- `getCookieValue(cookieString, name)`: Reads a cookie from `document.cookie` or a `Cookie` header, the value unquoted and URI-decoded (a malformed one being returned as it is), `null` when it isn't set.

#### Countries
- `Country`: All countries with their details (name, code, continent, etc.), based on ISO 3166-1 alpha-2.
- `formatCountryName`: Formats a country name from camelCase to a spaced string.
- `COUNTRIES_SELECT_FIELD`: Countries pre-formatted for use in select fields.
- `getCountryNameFromCode`: Returns the country name for a given ISO 3166-1 alpha-2 code.

#### Environment utilities
Contains utilities to validate environment variables at startup, with protection against private variables leaking into the client bundle.
- `checkEnvironmentVariables`: Checks that all required variables are present for the current environment (server or client) and throws if any are missing or if private variables are exposed to the client. Logs errors instead of throwing in production.
  ```typescript
  checkEnvironmentVariables(
      {
          public:  ["NODE_ENV", "NEXT_PUBLIC_APP_URL"],
          private: ["DATABASE_URL", "SECRET_KEY"],
      },
      {
          NODE_ENV:             process.env.NODE_ENV,
          NEXT_PUBLIC_APP_URL:  process.env.NEXT_PUBLIC_APP_URL,
          DATABASE_URL:         process.env.DATABASE_URL,
          SECRET_KEY:           process.env.SECRET_KEY,
      },
  )
  ```
  Note: the second argument must inline `process.env.X` calls directly, dynamic key access (`process.env[name]`) is eliminated by most bundlers at build time.
- `getRuntimeEnv(name, { globalName? })`: Reads a variable at runtime rather than at build time, from `process.env` on the server and from the window global set by `PublicEnvScript` (`__PUBLIC_ENV__` by default) in the browser, so that one build can serve several environments.
- `getPublicRuntimeEnv(names, { prefix?, globalName? })`: Collects the values of the variables carrying the public prefix (`NEXT_PUBLIC_` by default), the others being left out so that a private variable can never be sent to the browser.

#### Error utilities
- `formatErrorResponse`: Formats an error response object.
- `stringifyError`: Stringifies an error object.
- `parseCRUDError`: Parses the error from a CRUD call and returns a standardized error.
- `formatMessageAsStringifiedError`: Formats a message and error into a JSON string following the `FailedRequest` standard.
- `BaseErrors`: A set of standard HTTP error definitions. Extend it for your app:
  ```typescript
  export const AppErrors = {
      ...BaseErrors,
      // Add custom errors here
  } as const satisfies Record<string, ErrorObj>
  ```

#### Formatting utilities
- `isValidIntId`: Validates an integer ID parameter (for SQL databases, etc.).
- `isValidSlug`: Validates a slug string.
- `formatUnit`: Formats a number with a unit and optional time unit, using SI prefixes (k, M, G … Y).
- `formatHRTime`: Formats a high-resolution time (nanoseconds as `bigint`) into a human-readable string.
- `formatTime`: Formats a duration in milliseconds into a human-readable string.
- `formatPercentage`: Formats a number as a percentage string.
- `formatBytes`: Formats a byte count into a human-readable string (KB, MB, GB, etc.), negative and fractional counts included.
- `formatRelativeTime`: Formats a `Date` as a relative time string (e.g., `"just now"`, `"5m ago"`, `"3h ago"`).
- `formatDate`: Formats a `Date`, timestamp or date string as a locale-aware datetime string (e.g., `"04/25/2026, 03:45:00 PM"`), with optional `{ locale, ...Intl.DateTimeFormatOptions }` (e.g., `{ locale: "fr-FR", dateStyle: "medium" }` -> `"25 avr. 2026"`), `""` for an invalid date.
- `bigintToScientific`: Formats a `bigint` as a `[coefficient, exponent]` scientific notation tuple using only integer arithmetic, supports arbitrarily large values.
- `bigintToMetricFormatted`: Formats a `bigint` as a metric-prefixed string (e.g., `1500n` -> `"1.5k"`). Supports up to exa (E).
- `truncateString`: Truncates a string to a specified length, appending `"..."`.
- `parseQueryNumberArray`: Parses a comma-separated query string into an array of numbers.
- `parseQueryStringArray`: Parses a comma-separated query string into an array of strings.
- `slugifyName`: Slugifies a name, with support for automatic number incrementing on collision.

#### JSON utilities
- `formatJson`: Re-formats a JSON string with 4-space indentation.
- `stringify`: Stringifies a value with support for `BigInt` and functions, and for `Error` instances with `{ serializeErrors: true }` (off by default, as it exposes stack traces).

#### Locale utilities
- `createLocaleResolver({ locales, defaultLocale, cookieName })`: Creates the locale helpers of an app, typed on its locales:
  - `isLocale`: Checks whether a value is one of the supported locales.
  - `getLocaleFromCookieHeader`: Reads the locale cookie (from a `Cookie` header or `document.cookie`), `null` when missing or unsupported.
  - `getLocaleFromAcceptLanguage`: Picks the supported locale with the highest quality from an `Accept-Language` header, an exact match first, then the base language (`fr-CA` -> `fr`).
  - `resolve({ userLocale, cookieHeader, acceptLanguage })`: The user's setting, then the cookie, then `Accept-Language`, then `defaultLocale`.

#### Logger
A zero-dependency isomorphic Next.js-compatible logger that works in both browser and Node.js. ANSI indicators are automatically suppressed in browser environments.
- `nextLogger`: The default logger instance.
- `createNextLogger(prefix?, prefixColumnWidth?)`: Creates a new logger instance with an optional default prefix and column width for prefix alignment.
  At least one space is always inserted between the `[prefix]` block and the message, even when `prefixColumnWidth` is `0` or smaller than the prefix.
  - `.success` / `.info` / `.warn` / `.error` / `.debug`: Log at the respective level, an `Error` passed as `data` is printed as its stack trace, own properties and chain of causes.
  - `.withPrefix(prefix, prefixColumnWidth?)`: Returns a new logger with the given prefix fixed as its default, optionally overriding the parent's column width for prefix alignment.
- `generateNextLoggerPrefix(uuid, prefix?)`: Derives a short prefix from a UUID (e.g., `"worker-a1b"`), useful for per-job logger scoping.
- `NEXT_LOG_INDICATORS`: The ANSI indicator strings used by the logger (`success`, `warning`, `error`, `info`, `debug`).

#### Math utilities
- `mapRange`: Maps a number from one range to another (inverted output ranges included).
- `clamp`: Keeps a number between two bounds, the lower one winning when they cross.
- `roundTo(value, decimalPlaces?)`: Rounds a number to a number of decimal places without trailing zeros (e.g. `roundTo(1.256, 2)` -> `1.26`).
- `safeAverage`: Safely computes an average from a total and count (guards against division by zero).
- `safePercentage`: Safely computes a percentage from a numerator and denominator.

#### Middleware utilities
- `fullyPermissiveCspHeader`: A Content Security Policy header that allows everything, intended for development use.
- `getNonce(headers)`: Reads the nonce set by `createSecurityProxy` from Node.js or Fetch API headers (e.g. `getNonce(ctx.req?.headers)` in `getInitialProps`).

#### Observable store
- `ObservableStore`: A minimal observable state container, holding one state object that is replaced (never mutated) on each change, subclass it to add domain-specific helpers:
  ```typescript
  const preferencesStore = new ObservableStore<Preferences>(DEFAULT_PREFERENCES)

  const unsubscribe = preferencesStore.subscribe((next, previous) => {
      if (next.endpoint !== previous.endpoint) reconnect(next.endpoint)
  })

  preferencesStore.set({ endpoint: "http://localhost:3000" })
  ```
  - `get` returns the current state as `Readonly<T>`, replace it through `set` rather than mutating it.
  - `set` merges a patch and notifies the subscribers, unless every patched field already holds that value.
  - `subscribe` calls the listener with each new state and the last state it was notified of, a listener calling `set` is supported, every subscriber is still notified of each change once.
  - A throwing listener doesn't stop the others, its error is rethrown once they all ran (as an `AggregateError` when several threw).
  - `emit` notifies every subscriber of the current state without any change (e.g. to re-broadcast it).

#### Random utilities
- `randomInt(min, max)`: Picks a uniform random integer from `min` (inclusive) to `max` (exclusive) with `crypto.getRandomValues`, like `node:crypto`'s `randomInt`.
- `pickDistinctIntegers(lowest, highest, amount)`: Picks distinct integers out of an inclusive range uniformly, in ascending order.

#### String utilities
- `convertErrorToString`: Safely converts any error value to a string.
- `convertErrorToMessage`: Reduces any thrown value to a displayable message (an error's message, an object's `message`, or its JSON), never throwing.
- `escapeHtml`: Escapes `& < > " '`, for an element's content or an attribute's value.
- `decodeObjectURIComponents`: Decodes all string values of an object as URI components (e.g., for Next.js `req.query`).

#### Styling utilities
The color helpers read `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()` and `rgba()` colors.
- `shadeColor`: Shades a color by a given percentage, each channel clamped between 0 and 255.
- `invertHexColor`: Returns the inverse of a color (e.g., `"#aabbcc"` -> `"#554433"`).
- `applyHexColorOpacity`: Applies an opacity factor (0–1) to a color, returning an 8-character hex string.
- `toHexColor`: Converts a color to `#rrggbb`, `undefined` when it's transparent or unreadable.
- `toRgbaColor`: Converts a color and an opacity to `rgba()`, falling back to `color-mix()` for other values (e.g., `var(--x)`).
- `getLuminance` / `getContrastRatio`: The WCAG relative luminance (0–1) and contrast ratio (1–21) of colors, `NaN` for unreadable ones.

#### URL utilities
- `joinUrl(base, ...paths)`: Joins paths onto a base URL with exactly one slash per join, keeping the protocol's `//`, the query string after the path and the hash last.
- `fetchWithTimeout(url, { timeoutMs, ...init })`: Calls `fetch` with a timeout (combined with `init.signal`), throwing an `HttpResponseError` on a non-2xx status.
- `HttpResponseError`: The error of a non-2xx response, with its `method`, `url`, `status`, `statusText` and `body` (as text), its message leaving out the URL's query string.

Logger utilities (`@cybearl/cypack/logger`)
--------------------------------------------
A configurable, pino-based structured logger for Node.js server environments.
- `serverLogger`: The default logger instance. Supports levels `fatal`, `error`, `warn`, `info`, `debug`, `trace` and exposes chainable setters:
  - `setLevel`: Set the minimum log level.
  - `setShowLevel`: Toggle level display.
  - `setShowTimestamp`: Toggle timestamp display.
  - `setForeignObjectStartAtNewLine`: Start any attached foreign object on a new line.
  - `setForeignObjectPadding`: Set padding for foreign object alignment (also accepts `"after-timestamp"` and `"after-level"`).
  - `setForeignObjectIndent`: Set indentation for foreign objects.
  - `setAlignForeignObject`: Align all foreign objects to the same column.
  - `setParameters` / `resetParameters`: Set or reset all parameters at once.

Next.js utilities (`@cybearl/cypack/next`)
-------------------------------------------
#### API wrapper
- `NextApiWrapper`: Wraps a Next.js page-router API handler with structured method dispatch:
  ```typescript
  function read({ req, wrapper }: NextApiMethodInput) {
      if (!req.query.id) return wrapper.errorResponse(AppErrors.UNAUTHORIZED)
      return wrapper.successResponse(200, data)
  }

  export default async function handler(req: NextApiRequest, res: NextApiResponse) {
      const wrapper = new NextApiWrapper(req, res, { read })
      await wrapper.run()
  }
  ```

#### Public environment
- `PublicEnvScript`: Renders the inline script setting the public environment variables on the window global read by `getRuntimeEnv` (escaped for a `<script>`), to place in `_document`'s `<Head>` or a root layout:
  ```tsx
  <PublicEnvScript names={REQUIRED_ENV_VARS.public} nonce={nonce} />
  ```

#### Security proxy
- `createSecurityProxy({ appStatus, csp?, statusPaths?, redirectStatusPaths?, headers? })`: Creates the Next.js proxy setting a nonce-based Content Security Policy and the `x-nonce` request header, rewriting every page to a status page while `appStatus` isn't `enabled` (`/coming-soon` in development, `/unavailable` otherwise), redirecting the status pages to `/` while enabled, and setting the `nosniff` and HSTS response headers:
  ```typescript
  export const proxy = createSecurityProxy({ appStatus: PUBLIC_ENV.appStatus, csp: { appUrls: PUBLIC_ENV.appUrl } })

  // Next.js reads "config" statically, so it stays in the proxy file, the dots are escaped and the folders end
  // with a slash so that pages such as "/icons" or "/apidocs" still go through the proxy
  export const config = {
      matcher: [
          {
              source: "/((?!api/|_next/static/|_next/image|favicon[.-]|robots\\.txt|sitemap\\.xml|site\\.webmanifest|icon[.-]|apple-touch-icon[.-]|maskable-icon[.-]|og-image[.-]|assets/).*)",
              missing: [
                  { type: "header", key: "next-router-prefetch" },
                  { type: "header", key: "purpose", value: "prefetch" },
              ],
          },
      ],
  }
  ```
- `buildCspHeader({ nonce, isProduction?, appUrls?, extraSources? })`: Builds the strict nonce-based policy (Cybearl, Iconify, Google Fonts and YouTube allowed, plus the subdomains of `appUrls` and the `extraSources` of each directive), or `fullyPermissiveCspHeader` outside production.

#### CGAS status
- `createCGASStatusHandler({ status, marker, version?, message? })`: Creates the `pages/api/cgas/status.ts` handler, answering the CGAS status on GET, or the marker alone with `?markerOnly=true`.

Next.js client utilities (`@cybearl/cypack/next/client`)
---------------------------------------------------------
- `NonceProvider` / `useNonce()`: Provide and read the nonce of the page, kept after client-side navigations (where `getInitialProps` has no request to read it from).
- `useGoBack({ fallbackPath?, timeout? })`: Returns `handleGoBack`, going back with the Pages Router, or to `fallbackPath` (`/`) when there is no previous page.
- `useTabs(tabs, defaultTab, { mode?, key? })`: Returns `currentTab` and `handleTabChange` for controlled tabs, kept in the `key` search parameter (`tab`) in `"url"` mode, or in the component in `"state"` mode.

React utilities (`@cybearl/cypack/react`)
-----------------------------------------
- `useInterval(callback, delay)`: Calls a function every `delay` milliseconds, `null` pausing it, a new callback not restarting the countdown.
- `useAnimationFrame(callback, isActive?)`: Calls a function on every animation frame with the time elapsed since the previous one, pausable.
- `useDebouncedValue(value, delay)`: Returns a copy of a value that catches up once it stopped changing for `delay` milliseconds.
- `useMediaQuery(query, initialValue?)`: Tracks whether a media query matches, `initialValue` (false) while rendering on the server and hydrating.
- `useIsMobile()`: Tracks whether the viewport is narrower than the `md` breakpoint.
- `useBreakpoint()`: Tracks the widest breakpoint the viewport reaches, `null` below `sm`.
- `BREAKPOINTS`: The breakpoints in pixels, Tailwind's defaults plus `3xl` (2080) and `4xl` (2560).
- `useCanvas(canvasRef, containerRef?)`: Provides a canvas' 2D context, its container's size (the window's without one) and the device pixel ratio.
- `useOutsideClick(ref, callback)`: Calls a function when a pointer is pressed outside an element.
- `useWindowState(source)`: Tracks the Electron window state from the object of `createWindowControlsApi` (e.g. `window.api.windows`).

Electron utilities (`@cybearl/cypack/electron`)
-----------------------------------------------
#### IPC
- `safeHandle(channel, handler, { onError? })`: Registers an `ipcMain.handle` handler answering with an `IpcResult` instead of rejecting, sending only the error's name, message and code, and reporting the error to `onError` (defaults to `console.error`).

#### Windows
- `getWindowState`: Reads the focus, visibility, minimized, maximized and full screen state of a window.
- `attachWindowStateBroadcaster`: Sends a window's state to its renderer whenever it changes.
- `registerWindowControlsHandlers`: Lets a renderer read the state of its window, minimize, maximize or restore, and close it, on the `WINDOW_CONTROLS_CHANNELS` (overridable).
- `registerAppHandlers`: Answers with the app version and whether the calling renderer is the first to load, on the `APP_CHANNELS` (overridable).
- `loadRendererRoute(window, { filePath, route?, devServerUrlEnv? })`: Loads the dev server URL (ignored once packaged) or the built HTML file, with an optional hash route.
- `openExternalLinksInBrowser(window, { protocols?, onError? })`: Denies new windows and opens their links in the default browser, for http and https only by default.
- `restoreWindowPlacement` / `attachWindowPlacementPersistence`: Restore and save a window's bounds and maximized or full screen state through a `{ load, save }` store, fitted onto the attached displays.

#### Broadcasting
- `broadcastToAllWindows(channel, payload)`: Sends a message to every window that isn't destroyed.
- `bindStoreToChannel(store, channel)`: Broadcasts each new value of a store with a `subscribe` method (e.g. `ObservableStore`), returning the unsubscribe function.

Electron preload utilities (`@cybearl/cypack/electron/preload`)
---------------------------------------------------------------
Note: a sandboxed preload can't `require` packages, its bundler must bundle CyPack into it.
- `safeInvoke(channel, ...args)`: Invokes a `safeHandle` channel and returns its value, or throws an error rebuilt with the original name, message and code.
- `createWindowControlsApi`: Creates the `getState`, `onStateChange`, `minimize`, `toggleMaximize` and `close` controls of a window.
- `createAppApi`: Reads the app `version` and `isFirstLoad` (call it once per page).

Drizzle utilities (`@cybearl/cypack/drizzle`)
---------------------------------------------
- `runDatabaseMigrations({ db, migrationsFolder, fallbackSchema?, ... })`: Runs the pending node-postgres migrations of a folder, pushing `fallbackSchema` directly when the folder has no `meta/_journal.json` yet.
- `runDatabaseSchemaPush({ db, schema, allowDataLoss? })`: Pushes a schema through `drizzle-kit/api` (only loaded when called), logging its warnings, applying data loss unless `allowDataLoss` is `false`.
- `runDatabaseSeeders({ core, samples?, includeSamples? })`: Runs the `core` then the `samples` seeders in order (samples skipped in production by default), logging a failure without stopping, and returns the names of the failed seeders.
- `createPgPool(config, key?)`: Returns the `pg` pool cached on `globalThis` under a key, so that hot reloads reuse a single pool.

tRPC utilities (`@cybearl/cypack/trpc`)
---------------------------------------
- `createSessionHelpers(getSession, { extend?, logger? })`: Builds `loadSession` (from Node.js headers), `withSession` (for `getServerSideProps`) and `createContext` (with an `extend` hook to add to the context) from the app's session getter.
- `createAuthProcedures(t, { messages?, isAdmin? })`: Creates the public, protected (`UNAUTHORIZED` when signed out), unlocked (`FORBIDDEN` when locked) and admin (`FORBIDDEN`, from `session.isAdmin` by default) procedures from the app's tRPC root, `messages` being strings or a function (e.g. to translate them):
  ```typescript
  export const sessionHelpers = createSessionHelpers((headers: Headers) => auth.api.getSession({ headers }))

  export function createContext(opts: CreateNextContextOptions) {
      return sessionHelpers.createContext(opts)
  }

  const t = initTRPC.context<Awaited<ReturnType<typeof createContext>>>().create({ transformer: superjson })
  export const { publicProcedure, protectedProcedure, unlockedProcedure, adminProcedure } = createAuthProcedures(t)
  ```

Mail utilities (`@cybearl/cypack/mail`)
---------------------------------------
- `createSmtpTransporter({ host, port, user, password, secure?, from? })`: Creates a nodemailer SMTP transporter, `secure` defaulting to `port === 465`, with an optional default `from`.
- `sendMailSafely(transporter, mail, { errorMessage?, logger? })`: Sends an email without ever rejecting, logging a failure and resolving `false` (so it can be left unawaited).

SWR utilities (`@cybearl/cypack/swr`)
-------------------------------------
- `preloadQuery(name, query, onError?)`: Runs a query preloading data on the server, returning `undefined` on failure (reported through `nextLogger` unless `onError` is given).
- `serializeSwrFallback(entries)`: Serializes `[key, data]` pairs into a superjson string keyed like SWR's hooks, skipping `undefined` data and disabled keys.
- `parseSwrFallback(serialized)`: Parses it back (dates included) for `<SWRConfig value={{ fallback }}>`.
- `isFirstLoad(swr)`: `true` only while loading with no data yet, unlike SWR's `isLoading`, which stays `true` while the fallback data is shown.

Related types
-------------
**Backend**
- `Bit`: A single bit value used by `CyBuffer`.
- `BenchLogger`: The `{ debug, info, warn, error }` logger `Bench` prints its results with.
- `BenchmarkResult`: The result of a single benchmark run.
- `BenchmarkResults`: A map of benchmark results keyed by function name.
- `CryptoAes256GcmEncryptResult`: The result of an AES-256-GCM encryption call.
- `Endianness`: `"LE"` or `"BE"`.
- `FixedWindowLimiter` / `FixedWindowLimiterOptions` / `FixedWindowLimiterResult`: The limiter returned by `createFixedWindowLimiter`, its options and the result of a hit.
- `JsonStoreOptions<T>`: The options of a `JsonStore` (`filePath`, `defaults`, `normalize`, `onCorrupt`, `indent`).
- `StringEncoding`: Available string encoding options for `CyBuffer` string methods.

**Next.js**
- `NextApiMethodInput`: Input type for `NextApiWrapper` method handlers.
- `PublicEnvScriptProps`: The props of `PublicEnvScript` (`names`, `nonce`, `prefix`, `globalName`).
- `SecurityProxyOptions`, `CspHeaderOptions`, `CspSources`: The options of `createSecurityProxy` and `buildCspHeader`, and the sources of each CSP directive.
- `CGASStatusHandlerOptions`: The options of `createCGASStatusHandler`.

**Next.js client**
- `NonceProviderProps`, `UseGoBackOptions`, `UseGoBackResult`, `UseTabsOptions`, `UseTabsResult`: The props, options and results of the Next.js client utilities.

**React**
- `Breakpoint`: A breakpoint name (`"sm"` to `"4xl"`).
- `CanvasState` / `CanvasContainerSize`: What `useCanvas` returns, and the size of the canvas' container.
- `WindowStateSource`: The `{ getState, onStateChange }` object `useWindowState` reads from.

**Electron**
- `IpcResult<T>` / `IpcErrorInfo`: The answer of a `safeHandle` channel, and the error details it carries (both entries).
- `WindowState`, `WindowControlsChannels`, `WindowControlsOptions`, `AppChannels`, `AppOptions`: The window state and the channels of the window controls and app handlers (both entries).
- `SafeHandleOptions`, `LoadRendererRouteOptions`, `OpenExternalLinksOptions`, `Subscribable`: The options of the main process helpers, and the store shape `bindStoreToChannel` accepts.
- `WindowBounds`, `WindowPlacement`, `WindowPlacementStore`, `WindowPlacementOptions`: The saved window placement, its `{ load, save }` store and options.
- `IpcError`, `WindowControlsApi`, `AppApi`: The error thrown by `safeInvoke` and the preload APIs (preload entry).

**Drizzle**
- `DatabaseMigrationsOptions`, `DatabaseSchemaPushOptions`, `DatabaseSeedersOptions`: The options of the database helpers.
- `DatabaseSeeder`: A seeder function, `DatabaseLogger`: The logger the database helpers report to.

**tRPC**
- `AuthSession`, `AuthContext`, `AuthedContext`: The minimal session shape the procedures read, and the context with and without a session.
- `AuthProcedures`, `AuthedProcedure`, `AuthProceduresOptions`, `AuthMessages`, `AuthErrorKey`: The procedures returned by `createAuthProcedures` and their options.
- `SessionHelpers`, `SessionHelpersOptions`, `SessionGetter`, `SessionContext`, `SessionContextOptions`, `SessionRequestContext`: The helpers returned by `createSessionHelpers` and their options.

**Mail**
- `SmtpTransporterOptions`, `SendMailSafelyOptions`: The options of the mail helpers.

**SWR**
- `SwrFallbackEntry`: A `[key, data]` pair given to `serializeSwrFallback`.

**Frontend**
- `CSSDelay`: A CSS delay value, either a number (milliseconds) or a string (`"1s"`, `"500ms"`).
- `StorageParser<T>`: The function validating a value read by the storage helpers, `PushRecentItemOptions<T>`: The options of `pushRecentItem`.

**Main**
- `AsyncCache<T>` / `AsyncCacheOptions`: The cache returned by `createAsyncCache` and its options.
- `KeyedLock<Key>`: The function returned by `createKeyedLock`.
- `CGASStatus`: The CGAS status response object.
- `CGASStatusString`: The CGAS status string (`"enabled"`, `"disabled"`, `"in-maintenance"`, `"in-development"`).
- `ErrorObj`: The shape of a Cybearl error object.
- `FailedRequest`: A failed request response containing an error object.
- `FetchWithTimeoutInit` / `HttpResponseErrorDetails`: The options of `fetchWithTimeout` and the details of an `HttpResponseError`.
- `FormatDateOptions`: The options of `formatDate` (`locale` and `Intl.DateTimeFormatOptions`).
- `LocaleResolver<L>` / `LocaleResolverOptions<L>` / `LocaleResolveInput`: The helpers returned by `createLocaleResolver`, its options and the input of `resolve`.
- `NextLoggerInstance`: The type of a logger returned by `createNextLogger` or `withPrefix`.
- `NextLoggerOptions`: Options accepted by each log method (`prefix`, `data`).
- `ObservableStoreListener<T>`: A listener of an `ObservableStore`, called with the next state and the last state it was notified of.
- `PublicRuntimeEnvOptions` / `RuntimeEnvOptions`: The options of `getPublicRuntimeEnv` and `getRuntimeEnv`.
- `RequiredEnvVars`: The `{ public, private }` config shape for `checkEnvironmentVariables`.
- `RequestResult<T>`: A discriminated union of `SuccessfulRequest<T>` and `FailedRequest`.
- `StringifyOptions`: The options of `stringify` (`serializeErrors`).
- `SuccessfulRequest<T>`: A successful request response containing typed data.

Migrating from 2.x
------------------
- `serverLogger` moved from `@cybearl/cypack/backend` to `@cybearl/cypack/logger`, so that `backend` no longer loads pino and pino-pretty.
- `Bench` prints its results through `nextLogger` by default, pass `serverLogger` as its second argument to keep the previous output.

Migrating from 1.x
------------------
- `NextApiWrapper` and `NextApiMethodInput` moved from `@cybearl/cypack/backend` to `@cybearl/cypack/next`, so that `backend` no longer requires `next`.
- `NextAuthApiWrapper` and `NextAuthApiMethodInput` were removed.
- Behaviour changes in existing utilities:
  - `formatDate` returns `""` for an invalid date instead of `"Invalid Date"`.
  - `formatBytes` handles fractional and negative counts instead of returning `"... undefined"`.
  - `mapRange` maps and clamps inverted output ranges correctly (it always returned `outMax`).
  - `shadeColor`, `invertHexColor` and `applyHexColorOpacity` also read `#rgb`, `rgb()` and `rgba()` colors, an unreadable one being returned unchanged.
  - `nextLogger` prints an `Error` passed as `data` (its stack trace, properties and causes) instead of `{}`.

Contributing
------------
#### Git hooks
Running `npm install` automatically registers a `pre-push` hook (via `.githooks/`) that blocks
direct pushes to `main`, open a PR from a feature branch instead.

To install or re-install the hook manually:
```bash
npm run hooks:install
```
For an emergency override on a single push, set `ALLOW_PUSH_MAIN=1`:
```bash
ALLOW_PUSH_MAIN=1 git push origin main
```

Dev notes
---------
*N/A*
