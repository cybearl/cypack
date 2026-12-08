import {
    isFirstLoad,
    parseSwrFallback,
    preloadQuery,
    type SwrFallbackEntry,
    serializeSwrFallback,
} from "@/swr/fallback"

export type {
    // Fallback
    SwrFallbackEntry,
}
export {
    // Loading
    isFirstLoad,
    // Fallback
    parseSwrFallback,
    preloadQuery,
    serializeSwrFallback,
}
