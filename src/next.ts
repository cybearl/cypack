import { type CGASStatusHandlerOptions, createCGASStatusHandler } from "@/next/cgas"
import NextApiWrapper, { type NextApiMethodInput } from "@/next/nextApiWrapper"
import {
    buildCspHeader,
    type CspHeaderOptions,
    type CspSources,
    createSecurityProxy,
    type SecurityProxyOptions,
} from "@/next/proxy"
import PublicEnvScript, { type PublicEnvScriptProps } from "@/next/publicEnv"

export type {
    // CGAS status
    CGASStatusHandlerOptions,
    // Security proxy
    CspHeaderOptions,
    CspSources,
    // API wrapper
    NextApiMethodInput,
    // Public environment
    PublicEnvScriptProps,
    SecurityProxyOptions,
}
export {
    // Security proxy
    buildCspHeader,
    // CGAS status
    createCGASStatusHandler,
    createSecurityProxy,
    // API wrapper
    NextApiWrapper,
    // Public environment
    PublicEnvScript,
}
