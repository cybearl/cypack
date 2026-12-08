import {
    type AsyncCache,
    type AsyncCacheOptions,
    createAsyncCache,
    createKeyedLock,
    getBackoffDelay,
    type KeyedLock,
    mapWithConcurrency,
    sleep,
} from "@/main/async"
import { arrayEqual, isClient, isServer } from "@/main/checks"
import CyCONSTANTS from "@/main/constants"
import { getCookieValue } from "@/main/cookies"
import Country, { COUNTRIES_SELECT_FIELD, formatCountryName, getCountryNameFromCode } from "@/main/countries"
import {
    checkEnvironmentVariables,
    getPublicRuntimeEnv,
    getRuntimeEnv,
    type PublicRuntimeEnvOptions,
    type RequiredEnvVars,
    type RuntimeEnvOptions,
} from "@/main/env"
import {
    BaseErrors,
    formatErrorResponse,
    formatMessageAsStringifiedError,
    parseCRUDError,
    stringifyError,
} from "@/main/errors"
import {
    bigintToMetricFormatted,
    bigintToScientific,
    type FormatDateOptions,
    formatBytes,
    formatDate,
    formatHRTime,
    formatPercentage,
    formatRelativeTime,
    formatTime,
    formatUnit,
    isValidIntId,
    isValidSlug,
    parseQueryNumberArray,
    parseQueryStringArray,
    slugifyName,
    truncateString,
} from "@/main/formats"
import { formatJson, type StringifyOptions, stringify } from "@/main/json"
import {
    createLocaleResolver,
    type LocaleResolveInput,
    type LocaleResolver,
    type LocaleResolverOptions,
} from "@/main/locale"
import { clamp, mapRange, roundTo, safeAverage, safePercentage } from "@/main/maths"
import { fullyPermissiveCspHeader } from "@/main/middleware"
import {
    createNextLogger,
    generateNextLoggerPrefix,
    NEXT_LOG_INDICATORS,
    type NextLoggerInstance,
    type NextLoggerOptions,
    nextLogger,
} from "@/main/nextLogger"
import { getNonce } from "@/main/nonce"
import ObservableStore, { type ObservableStoreListener } from "@/main/observable"
import { pickDistinctIntegers, randomInt } from "@/main/random"
import { convertErrorToMessage, convertErrorToString, decodeObjectURIComponents, escapeHtml } from "@/main/strings"
import {
    applyHexColorOpacity,
    getContrastRatio,
    getLuminance,
    invertHexColor,
    shadeColor,
    toHexColor,
    toRgbaColor,
} from "@/main/styling"
import type { CGASStatus, CGASStatusString } from "@/main/types/cgas"
import type { ErrorObj, FailedRequest, RequestResult, SuccessfulRequest } from "@/main/types/requests"
import {
    type FetchWithTimeoutInit,
    fetchWithTimeout,
    HttpResponseError,
    type HttpResponseErrorDetails,
    joinUrl,
} from "@/main/urls"

export type {
    // Async
    AsyncCache,
    AsyncCacheOptions,
    CGASStatus,
    // CGAS
    CGASStatusString,
    // Errors
    ErrorObj,
    FailedRequest,
    // URLs
    FetchWithTimeoutInit,
    FormatDateOptions,
    HttpResponseErrorDetails,
    KeyedLock,
    // Locale
    LocaleResolveInput,
    LocaleResolver,
    LocaleResolverOptions,
    // Logger
    NextLoggerInstance,
    NextLoggerOptions,
    // Observable store
    ObservableStoreListener,
    PublicRuntimeEnvOptions,
    RequestResult,
    // Env
    RequiredEnvVars,
    RuntimeEnvOptions,
    // JSON
    StringifyOptions,
    // Requests
    SuccessfulRequest,
}
export {
    applyHexColorOpacity,
    // Checks
    arrayEqual,
    BaseErrors,
    bigintToMetricFormatted,
    bigintToScientific,
    COUNTRIES_SELECT_FIELD,
    // Countries
    Country,
    // Constants
    CyCONSTANTS,
    // Env
    checkEnvironmentVariables,
    clamp,
    convertErrorToMessage,
    // Strings
    convertErrorToString,
    // Async
    createAsyncCache,
    createKeyedLock,
    // Locale
    createLocaleResolver,
    createNextLogger,
    decodeObjectURIComponents,
    escapeHtml,
    // URLs
    fetchWithTimeout,
    formatBytes,
    formatCountryName,
    formatDate,
    // Errors
    formatErrorResponse,
    formatHRTime,
    // JSON
    formatJson,
    formatMessageAsStringifiedError,
    formatPercentage,
    formatRelativeTime,
    formatTime,
    formatUnit,
    // Middleware
    fullyPermissiveCspHeader,
    generateNextLoggerPrefix,
    getBackoffDelay,
    getContrastRatio,
    // Cookies
    getCookieValue,
    getCountryNameFromCode,
    getLuminance,
    // Nonce
    getNonce,
    getPublicRuntimeEnv,
    getRuntimeEnv,
    HttpResponseError,
    invertHexColor,
    isClient,
    isServer,
    // Formats
    isValidIntId,
    isValidSlug,
    joinUrl,
    // Maths
    mapRange,
    mapWithConcurrency,
    // Logger
    NEXT_LOG_INDICATORS,
    nextLogger,
    // Observable store
    ObservableStore,
    parseCRUDError,
    parseQueryNumberArray,
    parseQueryStringArray,
    // Random
    pickDistinctIntegers,
    randomInt,
    roundTo,
    safeAverage,
    safePercentage,
    // Styling
    shadeColor,
    sleep,
    slugifyName,
    stringify,
    stringifyError,
    toHexColor,
    toRgbaColor,
    truncateString,
}
