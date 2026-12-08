import {
    type AuthContext,
    type AuthErrorKey,
    type AuthedContext,
    type AuthedProcedure,
    type AuthMessages,
    type AuthProcedures,
    type AuthProceduresOptions,
    type AuthSession,
    createAuthProcedures,
} from "@/trpc/procedures"
import {
    createSessionHelpers,
    type SessionContext,
    type SessionContextOptions,
    type SessionGetter,
    type SessionHelpers,
    type SessionHelpersOptions,
    type SessionRequestContext,
} from "@/trpc/session"

export type {
    // Procedures
    AuthContext,
    AuthErrorKey,
    AuthedContext,
    AuthedProcedure,
    AuthMessages,
    AuthProcedures,
    AuthProceduresOptions,
    AuthSession,
    // Session
    SessionContext,
    SessionContextOptions,
    SessionGetter,
    SessionHelpers,
    SessionHelpersOptions,
    SessionRequestContext,
}
export {
    // Procedures
    createAuthProcedures,
    // Session
    createSessionHelpers,
}
