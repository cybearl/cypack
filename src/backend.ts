import Bench, { type BenchmarkResult, type BenchmarkResults } from "@/backend/bench"
import { generateCGASStatus } from "@/backend/cgas/status"
import { type CryptoAes256GcmEncryptResult, crypto } from "@/backend/crypto"
import CyBuffer, { type Bit, type Endianness, type StringEncoding } from "@/backend/cybuffer"
import { pathExists } from "@/backend/files"
import { convertNodeHeadersToWebHeaders } from "@/backend/headers"
import { getHostname } from "@/backend/host"
import JsonStore, { type JsonStoreOptions, readJsonFile, writeJsonAtomic } from "@/backend/json"
import serverLogger from "@/backend/logger"
import {
    createFixedWindowLimiter,
    type FixedWindowLimiter,
    type FixedWindowLimiterOptions,
    type FixedWindowLimiterResult,
} from "@/backend/rateLimit"
import { extractBearerToken, safeCompare } from "@/backend/tokens"

export type {
    // Bench
    BenchmarkResult,
    BenchmarkResults,
    // CyBuffer
    Bit,
    // Crypto
    CryptoAes256GcmEncryptResult,
    Endianness,
    // Rate limiting
    FixedWindowLimiter,
    FixedWindowLimiterOptions,
    FixedWindowLimiterResult,
    // JSON
    JsonStoreOptions,
    StringEncoding,
}
export {
    // Bench
    Bench,
    // CyBuffer
    CyBuffer,
    // Headers
    convertNodeHeadersToWebHeaders,
    // Rate limiting
    createFixedWindowLimiter,
    // Crypto
    crypto,
    // Tokens
    extractBearerToken,
    // CGAS
    generateCGASStatus,
    // Host
    getHostname,
    // JSON
    JsonStore,
    // Files
    pathExists,
    readJsonFile,
    safeCompare,
    // Logger
    serverLogger,
    writeJsonAtomic,
}
