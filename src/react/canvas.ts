import { type RefObject, useEffect, useState } from "react"

/**
 * The size of the element a canvas fills, or of the window.
 */
export type CanvasContainerSize = {
    /**
     * The width of the content box, in CSS pixels.
     */
    width: number

    /**
     * The height of the content box, in CSS pixels.
     */
    height: number
}

/**
 * What `useCanvas` returns.
 */
export type CanvasState = {
    /**
     * The 2D context of the canvas, `null` until the canvas is mounted or when it can't give one
     * (e.g. it already has a WebGL context).
     */
    context: CanvasRenderingContext2D | null

    /**
     * The size of the container, or of the window without one, `null` until measured, the same object
     * as long as it doesn't change.
     */
    containerSize: CanvasContainerSize | null

    /**
     * The number of device pixels per CSS pixel (e.g. 2 on a HiDPI screen), to multiply the size of the canvas
     * backing store by for a sharp drawing, 1 until mounted.
     */
    pixelRatio: number
}

/**
 * Tracks the device pixel ratio, which changes with the browser zoom or when the window moves to another screen,
 * through a media query matching its current value.
 * @returns The device pixel ratio, 1 until mounted.
 */
function usePixelRatio(): number {
    const [pixelRatio, setPixelRatio] = useState(1)

    useEffect(() => {
        let mediaQueryList: MediaQueryList | null = null

        /**
         * Reads the device pixel ratio, then listens for the next change of it.
         */
        const update = () => {
            mediaQueryList?.removeEventListener("change", update)
            setPixelRatio(window.devicePixelRatio || 1)

            mediaQueryList = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
            mediaQueryList.addEventListener("change", update)
        }

        update()

        return () => mediaQueryList?.removeEventListener("change", update)
    }, [])

    return pixelRatio
}

/**
 * Provides the 2D context of a canvas along with the size of its container (or of the window) and the device pixel
 * ratio, all tracked, a canvas or a container mounted later (e.g. behind a condition) being picked up.
 * @param canvasRef The ref of the canvas.
 * @param containerRef The ref of the element whose size is tracked (optional, the window's size is tracked without it).
 * @returns The 2D context, the size of the container and the device pixel ratio.
 */
export function useCanvas(
    canvasRef: RefObject<HTMLCanvasElement | null>,
    containerRef?: RefObject<HTMLElement | null>,
): CanvasState {
    const [context, setContext] = useState<CanvasRenderingContext2D | null>(null)
    const [container, setContainer] = useState<HTMLElement | null>(null)
    const [containerSize, setContainerSize] = useState<CanvasContainerSize | null>(null)
    const pixelRatio = usePixelRatio()
    const isWindowSized = !containerRef

    // Runs after every render to pick up the elements once mounted, setting an unchanged state renders nothing
    useEffect(() => {
        if (canvasRef.current !== (context?.canvas ?? null)) setContext(canvasRef.current?.getContext("2d") ?? null)

        setContainer(containerRef?.current ?? null)
    })

    useEffect(() => {
        /**
         * Stores a measured size, keeping the previous object when it's the same so that its dependents don't rerun.
         * @param width The measured width, in CSS pixels.
         * @param height The measured height, in CSS pixels.
         */
        const updateSize = (width: number, height: number) => {
            setContainerSize(previous =>
                previous?.width === width && previous.height === height ? previous : { width, height },
            )
        }

        if (isWindowSized) {
            /**
             * Measures the window.
             */
            const updateWindowSize = () => updateSize(window.innerWidth, window.innerHeight)

            updateWindowSize()
            window.addEventListener("resize", updateWindowSize)

            return () => window.removeEventListener("resize", updateWindowSize)
        }

        if (!container) {
            setContainerSize(null)
            return
        }

        const resizeObserver = new ResizeObserver(entries => {
            for (const entry of entries) updateSize(entry.contentRect.width, entry.contentRect.height)
        })

        resizeObserver.observe(container)

        return () => resizeObserver.disconnect()
    }, [isWindowSized, container])

    return {
        context,
        containerSize,
        pixelRatio,
    }
}
