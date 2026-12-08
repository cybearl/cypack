// @vitest-environment happy-dom
import { cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { useOutsideClick } from "@/react/outsideClick"

/**
 * Presses a pointer on an element.
 * @param target The pressed element.
 */
function press(target: EventTarget) {
    target.dispatchEvent(
        new PointerEvent("pointerdown", {
            bubbles: true,
            composed: true,
        }),
    )
}

let panel: HTMLDivElement
let child: HTMLButtonElement
let outside: HTMLDivElement

beforeEach(() => {
    panel = document.createElement("div")
    child = document.createElement("button")
    outside = document.createElement("div")

    panel.append(child)
    document.body.append(panel, outside)
})

afterEach(() => {
    cleanup()
    document.body.replaceChildren()
})

describe("outsideClick", () => {
    describe("useOutsideClick", () => {
        test("It should call the callback with the event when the pointer is pressed outside the element", () => {
            const callback = vi.fn()
            renderHook(() => useOutsideClick({ current: panel }, callback))

            press(outside)
            press(document.body)

            expect(callback).toHaveBeenCalledTimes(2)
            expect(callback.mock.calls[0][0]).toBeInstanceOf(PointerEvent)
        })

        test("It should not call the callback when the pointer is pressed on the element or inside it", () => {
            const callback = vi.fn()
            renderHook(() => useOutsideClick({ current: panel }, callback))

            press(panel)
            press(child)

            expect(callback).not.toHaveBeenCalled()
        })

        test("It should see the presses on an element stopping their propagation", () => {
            const callback = vi.fn()
            outside.addEventListener("pointerdown", event => event.stopPropagation())
            renderHook(() => useOutsideClick({ current: panel }, callback))

            press(outside)

            expect(callback).toHaveBeenCalledTimes(1)
        })

        test("It should treat a press inside a shadow root of the element as inside", () => {
            const callback = vi.fn()
            const shadowButton = document.createElement("button")
            panel.attachShadow({ mode: "open" }).append(shadowButton)
            renderHook(() => useOutsideClick({ current: panel }, callback))

            press(shadowButton)

            expect(callback).not.toHaveBeenCalled()
        })

        test("It should do nothing while the element is unmounted", () => {
            const callback = vi.fn()
            renderHook(() => useOutsideClick({ current: null }, callback))

            press(outside)

            expect(callback).not.toHaveBeenCalled()
        })

        test("It should call the latest callback without re-attaching the listener", () => {
            const firstCallback = vi.fn()
            const secondCallback = vi.fn()
            const ref = { current: panel }
            const addEventListener = vi.spyOn(document, "addEventListener")

            const hook = renderHook((props: { callback: () => void }) => useOutsideClick(ref, props.callback), {
                initialProps: { callback: firstCallback },
            })

            hook.rerender({ callback: secondCallback })
            press(outside)

            expect(firstCallback).not.toHaveBeenCalled()
            expect(secondCallback).toHaveBeenCalledTimes(1)
            expect(addEventListener.mock.calls.filter(call => call[0] === "pointerdown")).toHaveLength(1)
        })

        test("It should stop listening once unmounted", () => {
            const callback = vi.fn()
            const hook = renderHook(() => useOutsideClick({ current: panel }, callback))

            hook.unmount()
            press(outside)

            expect(callback).not.toHaveBeenCalled()
        })
    })
})
