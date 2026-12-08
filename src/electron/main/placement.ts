import { type BrowserWindow, type Rectangle, screen } from "electron"

/**
 * The size and position of a window, in pixels.
 */
export type WindowBounds = {
    /**
     * The horizontal position of the left edge of the window.
     */
    x: number

    /**
     * The vertical position of the top edge of the window.
     */
    y: number

    /**
     * The width of the window.
     */
    width: number

    /**
     * The height of the window.
     */
    height: number
}

/**
 * The size, position and state a window is put back to on the next launch.
 */
export type WindowPlacement = {
    /**
     * The bounds of the window while neither maximized nor in full screen, `null` until first saved.
     */
    bounds: WindowBounds | null

    /**
     * Whether the window was maximized.
     */
    isMaximized: boolean

    /**
     * Whether the window was in full screen mode.
     */
    isFullScreen: boolean
}

/**
 * Where a window placement is persisted, such as a field of a `JsonStore`.
 */
export type WindowPlacementStore = {
    /**
     * Reads the saved placement, which may be partial or missing (any unusable field is ignored).
     * @returns The saved placement, or a promise of it.
     */
    load(): Promise<Partial<WindowPlacement> | null | undefined> | Partial<WindowPlacement> | null | undefined

    /**
     * Saves a placement, a thrown error or a rejected promise is reported to `onError`.
     * @param placement The placement to save.
     * @returns Nothing, or a promise settled once the placement is saved.
     */
    // biome-ignore lint/suspicious/noConfusingVoidType: Lets a synchronous save without a return statement type-check
    save(placement: WindowPlacement): Promise<unknown> | void
}

/**
 * The options of the window placement helpers.
 */
export type WindowPlacementOptions = {
    /**
     * How many pixels of the window have to stay on a display, horizontally and below its top edge,
     * for its saved position to be kept rather than centered (optional, defaults to 64).
     */
    minimumVisiblePx?: number

    /**
     * How long a move or a resize is left to settle before the placement is saved, in milliseconds
     * (optional, defaults to 300).
     */
    saveDebounceMs?: number

    /**
     * Called when the store fails to load or save the placement (optional, defaults to logging it through `console.error`).
     */
    onError?: (error: unknown) => void
}

/**
 * The default number of pixels of a window that have to stay on a display.
 */
const DEFAULT_MINIMUM_VISIBLE_PX = 64

/**
 * The default delay before the placement of a window is saved, in milliseconds.
 */
const DEFAULT_SAVE_DEBOUNCE_MS = 300

/**
 * Logs a failed load or save through `console.error`, the default `onError` of the placement helpers.
 * @param error The error the store failed with.
 */
function logPlacementError(error: unknown) {
    console.error("[electron] Failed to load or save the window placement:", error)
}

/**
 * Checks that saved bounds carry four finite numbers and a positive size.
 * @param bounds The saved bounds.
 * @returns Whether they can be restored.
 */
function isUsableBounds(bounds: WindowBounds | null | undefined): bounds is WindowBounds {
    if (typeof bounds !== "object" || bounds === null) return false
    if (![bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite)) return false

    return bounds.width > 0 && bounds.height > 0
}

/**
 * Checks whether a window at the given bounds keeps enough of itself on a work area, horizontally,
 * and keeps its top edge (where the title bar sits) on it.
 * @param bounds The bounds to check.
 * @param workArea The work area of the display they land on.
 * @param minimumVisiblePx How many pixels of the window have to stay on the work area.
 * @returns Whether the window can be reached at these bounds.
 */
function isReachable(bounds: WindowBounds, workArea: Rectangle, minimumVisiblePx: number): boolean {
    const isOverlappingHorizontally =
        bounds.x + bounds.width > workArea.x + minimumVisiblePx &&
        bounds.x < workArea.x + workArea.width - minimumVisiblePx

    const isTopEdgeReachable = bounds.y >= workArea.y && bounds.y < workArea.y + workArea.height - minimumVisiblePx

    return isOverlappingHorizontally && isTopEdgeReachable
}

/**
 * Fits saved bounds onto the displays attached right now: the size is capped to the work area of
 * the display they overlap most (or the nearest one), and the window is centered on it when out of reach.
 * @param bounds The saved bounds.
 * @param minimumVisiblePx How many pixels of the window have to stay on the work area.
 * @returns The bounds to restore.
 */
function fitBoundsToDisplays(bounds: WindowBounds, minimumVisiblePx: number): WindowBounds {
    const rounded: WindowBounds = {
        x: Math.round(bounds.x),
        y: Math.round(bounds.y),
        width: Math.round(bounds.width),
        height: Math.round(bounds.height),
    }

    const workArea = screen.getDisplayMatching(rounded).workArea
    const width = Math.min(rounded.width, workArea.width)
    const height = Math.min(rounded.height, workArea.height)

    const fitted: WindowBounds = {
        x: rounded.x,
        y: rounded.y,
        width,
        height,
    }

    if (isReachable(fitted, workArea, minimumVisiblePx)) return fitted

    return {
        x: Math.round(workArea.x + (workArea.width - width) / 2),
        y: Math.round(workArea.y + (workArea.height - height) / 2),
        width,
        height,
    }
}

/**
 * Reads the placement of a window worth saving.
 * @param window The window to read.
 * @returns Its current placement.
 */
function readPlacement(window: BrowserWindow): WindowPlacement {
    const normalBounds = window.getNormalBounds()

    return {
        bounds: {
            x: normalBounds.x,
            y: normalBounds.y,
            width: normalBounds.width,
            height: normalBounds.height,
        },
        isMaximized: window.isMaximized(),
        isFullScreen: window.isFullScreen(),
    }
}

/**
 * Puts a window back to its saved size, position and state, fitted onto the displays attached right now,
 * a failed load is reported to `onError` and leaves the window as it is.
 * @param window The window to restore, ideally not shown yet.
 * @param store Where the placement is persisted.
 * @param options The options of the placement (optional).
 */
export async function restoreWindowPlacement(
    window: BrowserWindow,
    store: WindowPlacementStore,
    options?: WindowPlacementOptions,
): Promise<void> {
    const onError = options?.onError ?? logPlacementError
    let placement: Partial<WindowPlacement> | null | undefined

    try {
        placement = await store.load()
    } catch (error) {
        onError(error)
        return
    }

    if (!placement || window.isDestroyed()) return

    if (isUsableBounds(placement.bounds)) {
        window.setBounds(fitBoundsToDisplays(placement.bounds, options?.minimumVisiblePx ?? DEFAULT_MINIMUM_VISIBLE_PX))
    }

    if (placement.isFullScreen === true) window.setFullScreen(true)
    else if (placement.isMaximized === true) window.maximize()
}

/**
 * Saves the placement of a window whenever it is moved, resized, maximized or put in full screen,
 * once the change has settled, and right away when it closes, a failed save is reported to `onError`.
 * @param window The window to follow.
 * @param store Where the placement is persisted.
 * @param options The options of the placement (optional).
 */
export function attachWindowPlacementPersistence(
    window: BrowserWindow,
    store: WindowPlacementStore,
    options?: WindowPlacementOptions,
) {
    const onError = options?.onError ?? logPlacementError
    let timeout: ReturnType<typeof setTimeout> | null = null

    /**
     * Saves the placement of the window, unless it is destroyed or minimized (the platforms
     * disagree on the bounds a minimized window reports).
     */
    const save = () => {
        if (window.isDestroyed() || window.isMinimized()) return

        try {
            Promise.resolve(store.save(readPlacement(window))).catch(onError)
        } catch (error) {
            onError(error)
        }
    }

    /**
     * Holds the save back until the move or the resize has settled.
     */
    const scheduleSave = () => {
        if (timeout) clearTimeout(timeout)
        timeout = setTimeout(save, options?.saveDebounceMs ?? DEFAULT_SAVE_DEBOUNCE_MS)
    }

    // Size and position
    window.on("resize", scheduleSave)
    window.on("move", scheduleSave)

    // State
    window.on("maximize", scheduleSave)
    window.on("unmaximize", scheduleSave)
    window.on("enter-full-screen", scheduleSave)
    window.on("leave-full-screen", scheduleSave)

    // A window closed right after being moved would otherwise take its pending save down with it
    window.on("close", () => {
        if (timeout) clearTimeout(timeout)
        timeout = null
        save()
    })
}
