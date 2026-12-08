import { useAnimationFrame } from "@/react/animationFrame"
import { type CanvasContainerSize, type CanvasState, useCanvas } from "@/react/canvas"
import { useDebouncedValue } from "@/react/debouncedValue"
import { useInterval } from "@/react/interval"
import { BREAKPOINTS, type Breakpoint, useBreakpoint, useIsMobile, useMediaQuery } from "@/react/mediaQuery"
import { useOutsideClick } from "@/react/outsideClick"
import { useWindowState, type WindowStateSource } from "@/react/windowState"

export type {
    // Media queries
    Breakpoint,
    // Canvas
    CanvasContainerSize,
    CanvasState,
    // Window state
    WindowStateSource,
}
export {
    // Media queries
    BREAKPOINTS,
    // Timers
    useAnimationFrame,
    // Media queries
    useBreakpoint,
    // Canvas
    useCanvas,
    // Timers
    useDebouncedValue,
    useInterval,
    // Media queries
    useIsMobile,
    useMediaQuery,
    // Events
    useOutsideClick,
    // Window state
    useWindowState,
}
