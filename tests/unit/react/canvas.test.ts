// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { type CanvasState, useCanvas } from "@/react/canvas"

/**
 * A ref holding an element, `null` while it's unmounted.
 */
type ElementRef<T extends Element> = {
    /**
     * The element.
     */
    current: T | null
}

/**
 * A fake `ResizeObserver`, measuring nothing by itself, the tests report the sizes through `resize`.
 */
class FakeResizeObserver {
    /**
     * Every observer created since the last reset.
     */
    static instances: FakeResizeObserver[] = []

    /**
     * The function called with the measured sizes.
     */
    callback: ResizeObserverCallback

    /**
     * The observed elements.
     */
    elements = new Set<Element>()

    /**
     * Creates the observer and registers it.
     * @param callback The function called with the measured sizes.
     */
    constructor(callback: ResizeObserverCallback) {
        this.callback = callback
        FakeResizeObserver.instances.push(this)
    }

    /**
     * Starts observing an element.
     * @param element The element.
     */
    observe(element: Element) {
        this.elements.add(element)
    }

    /**
     * Stops observing every element.
     */
    disconnect() {
        this.elements.clear()
    }

    /**
     * Reports a new size of an observed element, the way the browser does after a layout.
     * @param element The element.
     * @param width The width of its content box.
     * @param height The height of its content box.
     */
    resize(element: Element, width: number, height: number) {
        if (!this.elements.has(element)) return

        const entry = {
            target: element,
            contentRect: { width, height },
        } as unknown as ResizeObserverEntry

        act(() => this.callback([entry], this as unknown as ResizeObserver))
    }
}

/**
 * Reports a new size of an element to every observer observing it.
 * @param element The element.
 * @param width The width of its content box.
 * @param height The height of its content box.
 */
function resizeElement(element: Element, width: number, height: number) {
    for (const observer of FakeResizeObserver.instances) observer.resize(element, width, height)
}

/**
 * Counts the elements currently observed.
 * @returns The number of observed elements.
 */
function countObservedElements(): number {
    return FakeResizeObserver.instances.reduce((count, observer) => count + observer.elements.size, 0)
}

/**
 * Stubs the device pixel ratio along with the resolution media queries reading it.
 * @param initialPixelRatio The device pixel ratio.
 * @returns A function changing the device pixel ratio, notifying the media query lists whose result changed.
 */
function stubPixelRatio(initialPixelRatio: number) {
    let pixelRatio = initialPixelRatio
    const lists = new Set<{ media: string; matches: boolean; listeners: Set<() => void> }>()

    vi.stubGlobal("devicePixelRatio", pixelRatio)
    vi.stubGlobal("matchMedia", (query: string) => {
        const list = {
            media: query,
            matches: query === `(resolution: ${pixelRatio}dppx)`,
            listeners: new Set<() => void>(),
            addEventListener: (_type: string, listener: () => void) => list.listeners.add(listener),
            removeEventListener: (_type: string, listener: () => void) => list.listeners.delete(listener),
        }

        lists.add(list)

        return list
    })

    return {
        setPixelRatio: (nextPixelRatio: number) => {
            pixelRatio = nextPixelRatio
            vi.stubGlobal("devicePixelRatio", pixelRatio)

            act(() => {
                for (const list of lists) {
                    const matches = list.media === `(resolution: ${pixelRatio}dppx)`
                    if (matches === list.matches) continue

                    list.matches = matches
                    for (const listener of [...list.listeners]) listener()
                }
            })
        },
        countListeners: () => [...lists].reduce((count, list) => count + list.listeners.size, 0),
    }
}

/**
 * Renders `useCanvas` with refs whose elements can be changed before a `rerender`.
 * @param canvas The canvas element, `null` while unmounted.
 * @param container The container element, `null` while unmounted, `undefined` to track the window.
 * @returns The rendered hook and its refs.
 */
function renderCanvas(canvas: HTMLCanvasElement | null, container?: HTMLElement | null) {
    const canvasRef: ElementRef<HTMLCanvasElement> = { current: canvas }
    const containerRef: ElementRef<HTMLElement> | undefined =
        container === undefined ? undefined : { current: container }

    return {
        hook: renderHook(() => useCanvas(canvasRef, containerRef)),
        canvasRef,
        containerRef,
    }
}

beforeEach(() => {
    FakeResizeObserver.instances = []
    vi.stubGlobal("ResizeObserver", FakeResizeObserver)

    // Happy DOM draws nothing, each canvas gets one fake context, as a browser always returns the same one
    const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>()

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
        const context = contexts.get(this) ?? ({ canvas: this } as unknown as CanvasRenderingContext2D)
        contexts.set(this, context)

        return context
    } as unknown as HTMLCanvasElement["getContext"])

    stubPixelRatio(1)
})

afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

describe("canvas", () => {
    describe("useCanvas", () => {
        test("It should provide the 2D context of the canvas and the size of its container", () => {
            const canvas = document.createElement("canvas")
            const container = document.createElement("div")
            const rendered = renderCanvas(canvas, container)

            expect(rendered.hook.result.current.context?.canvas).toBe(canvas)
            expect(rendered.hook.result.current.containerSize).toBe(null)

            resizeElement(container, 300, 150)
            expect(rendered.hook.result.current.containerSize).toEqual({ width: 300, height: 150 })
        })

        test("It should pick up a canvas and a container mounted after the first render", () => {
            const rendered = renderCanvas(null, null)

            expect(rendered.hook.result.current.context).toBe(null)
            expect(countObservedElements()).toBe(0)

            const canvas = document.createElement("canvas")
            const container = document.createElement("div")
            rendered.canvasRef.current = canvas
            if (rendered.containerRef) rendered.containerRef.current = container
            rendered.hook.rerender()

            expect(rendered.hook.result.current.context?.canvas).toBe(canvas)
            expect(countObservedElements()).toBe(1)

            resizeElement(container, 640, 480)
            expect(rendered.hook.result.current.containerSize).toEqual({ width: 640, height: 480 })
        })

        test("It should drop the context and the size once the elements are unmounted", () => {
            const container = document.createElement("div")
            const rendered = renderCanvas(document.createElement("canvas"), container)
            resizeElement(container, 300, 150)

            rendered.canvasRef.current = null
            if (rendered.containerRef) rendered.containerRef.current = null
            rendered.hook.rerender()

            expect(rendered.hook.result.current.context).toBe(null)
            expect(rendered.hook.result.current.containerSize).toBe(null)
            expect(countObservedElements()).toBe(0)
        })

        test("It should keep the same size object while the size doesn't change", () => {
            const container = document.createElement("div")
            const rendered = renderCanvas(document.createElement("canvas"), container)
            const sizes = new Set<CanvasState["containerSize"]>()

            resizeElement(container, 300, 150)
            sizes.add(rendered.hook.result.current.containerSize)

            resizeElement(container, 300, 150)
            sizes.add(rendered.hook.result.current.containerSize)
            expect(sizes.size).toBe(1)

            resizeElement(container, 301, 150)
            sizes.add(rendered.hook.result.current.containerSize)
            expect(sizes.size).toBe(2)
        })

        test("It should track the size of the window without a container", () => {
            vi.stubGlobal("innerWidth", 1280)
            vi.stubGlobal("innerHeight", 720)

            const rendered = renderCanvas(document.createElement("canvas"))
            expect(rendered.hook.result.current.containerSize).toEqual({ width: 1280, height: 720 })

            vi.stubGlobal("innerWidth", 800)
            vi.stubGlobal("innerHeight", 600)
            act(() => {
                window.dispatchEvent(new Event("resize"))
            })

            expect(rendered.hook.result.current.containerSize).toEqual({ width: 800, height: 600 })
            expect(countObservedElements()).toBe(0)
        })

        test("It should track the device pixel ratio", () => {
            const pixelRatio = stubPixelRatio(2)
            const rendered = renderCanvas(document.createElement("canvas"), document.createElement("div"))

            expect(rendered.hook.result.current.pixelRatio).toBe(2)

            pixelRatio.setPixelRatio(1.5)
            expect(rendered.hook.result.current.pixelRatio).toBe(1.5)
            expect(pixelRatio.countListeners()).toBe(1)
        })

        test("It should stop observing and listening once unmounted", () => {
            const pixelRatio = stubPixelRatio(1)
            const removeEventListener = vi.spyOn(window, "removeEventListener")
            const container = document.createElement("div")

            const withContainer = renderCanvas(document.createElement("canvas"), container)
            const withoutContainer = renderCanvas(document.createElement("canvas"))

            withContainer.hook.unmount()
            withoutContainer.hook.unmount()

            expect(countObservedElements()).toBe(0)
            expect(pixelRatio.countListeners()).toBe(0)
            expect(removeEventListener).toHaveBeenCalledWith("resize", expect.any(Function))
        })
    })
})
