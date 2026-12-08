import type { NextApiRequest, NextApiResponse } from "next"
import { generateCGASStatus } from "@/backend/cgas/status"
import type { CGASStatusString } from "@/main/types/cgas"
import NextApiWrapper from "@/next/nextApiWrapper"

/**
 * The options of `createCGASStatusHandler`.
 */
export type CGASStatusHandlerOptions = {
    /**
     * The status of the app (e.g. `PUBLIC_ENV.appStatus`).
     */
    status: CGASStatusString

    /**
     * The marker identifying the app (e.g. `PUBLIC_ENV.cgasMarker`).
     */
    marker: string

    /**
     * The version of the app, without the "v" prefix (optional, reported as "unavailable" when missing).
     */
    version?: string

    /**
     * The message sent along with the status (optional, defaults to `generateCGASStatus`'s message).
     */
    message?: string
}

/**
 * Creates the Pages Router API route answering the CGAS status of the app on GET (405 on any other
 * method), or its marker alone when the `markerOnly` query parameter is "true".
 * @param options The status, the marker, the version and the message of the app.
 * @returns The API route handler, to export as the default export of `pages/api/cgas/status.ts`.
 */
export function createCGASStatusHandler(
    options: CGASStatusHandlerOptions,
): (req: NextApiRequest, res: NextApiResponse) => Promise<void> {
    return async (req, res) => {
        const wrapper = new NextApiWrapper(req, res, {
            read: input => {
                const status = generateCGASStatus(
                    options.status,
                    options.marker,
                    options.version,
                    options.message,
                    input.req.query.markerOnly === "true",
                )

                input.wrapper.successResponse(200, status)
            },
        })

        await wrapper.run()
    }
}
