import { fallbackCGASStatus, getCGASStatus } from "@/frontend/cgas/status"
import {
    getRecentItems,
    type PushRecentItemOptions,
    parseFiniteNumber,
    pushRecentItem,
    readStorage,
    type StorageParser,
    writeStorage,
} from "@/frontend/storage"
import { type CSSDelay, cn, convertCssDelayToMs } from "@/frontend/styling"
import { addParamsToUrl, currentUrlOrigin } from "@/frontend/urls"

export type {
    // Styling
    CSSDelay,
    // Storage
    PushRecentItemOptions,
    StorageParser,
}
export {
    // URLs
    addParamsToUrl,
    // Styling
    cn,
    convertCssDelayToMs,
    currentUrlOrigin,
    fallbackCGASStatus,
    // CGAS
    getCGASStatus,
    // Storage
    getRecentItems,
    parseFiniteNumber,
    pushRecentItem,
    readStorage,
    writeStorage,
}
