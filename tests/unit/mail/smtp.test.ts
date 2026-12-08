import { afterEach, describe, expect, test, vi } from "vitest"
import { createSmtpTransporter, sendMailSafely } from "@/mail/smtp"
import { nextLogger } from "@/main/nextLogger"

const mocks = vi.hoisted(() => ({
    createTransport: vi.fn((..._args: unknown[]) => ({ sendMail: vi.fn() })),
}))

vi.mock("nodemailer", () => ({
    default: {
        createTransport: mocks.createTransport,
    },
}))

/**
 * Creates a logger whose methods are mocks.
 * @returns The logger.
 */
function createLogger() {
    return {
        error: vi.fn(),
    }
}

describe("smtp", () => {
    afterEach(() => {
        vi.restoreAllMocks()
        mocks.createTransport.mockClear()
    })

    describe("createSmtpTransporter", () => {
        test("It should create an authenticated transporter, secure on port 465", () => {
            const transporter = createSmtpTransporter({
                host: "smtp.cybearl.com",
                port: 465,
                user: "noreply@cybearl.com",
                password: "secret",
            })

            expect(transporter).toBe(mocks.createTransport.mock.results[0].value)
            expect(mocks.createTransport).toHaveBeenCalledExactlyOnceWith(
                {
                    host: "smtp.cybearl.com",
                    port: 465,
                    secure: true,
                    auth: {
                        user: "noreply@cybearl.com",
                        pass: "secret",
                    },
                },
                undefined,
            )
        })

        test("It should not be secure from the start on any other port, to upgrade with STARTTLS", () => {
            createSmtpTransporter({
                host: "smtp.cybearl.com",
                port: 587,
            })

            expect(mocks.createTransport.mock.calls[0][0]).toMatchObject({ secure: false })
        })

        test("It should follow an explicit secure option over the port", () => {
            createSmtpTransporter({
                port: 465,
                secure: false,
            })
            createSmtpTransporter({
                port: 2525,
                secure: true,
            })

            expect(mocks.createTransport.mock.calls[0][0]).toMatchObject({ secure: false })
            expect(mocks.createTransport.mock.calls[1][0]).toMatchObject({ secure: true })
        })

        test("It should not authenticate without a user", () => {
            createSmtpTransporter({
                host: undefined,
                port: 25,
                user: undefined,
                password: undefined,
            })

            expect(mocks.createTransport.mock.calls[0][0]).toMatchObject({ auth: undefined })
        })

        test("It should set the default sender of the emails", () => {
            createSmtpTransporter({
                port: 465,
                from: "noreply@cybearl.com",
            })

            expect(mocks.createTransport.mock.calls[0][1]).toEqual({ from: "noreply@cybearl.com" })
        })
    })

    describe("sendMailSafely", () => {
        const MAIL = {
            to: "user@cybearl.com",
            subject: "Email Verification",
            text: "Please verify your email.",
        }

        test("It should send the email and resolve true", async () => {
            const transporter = { sendMail: vi.fn(async () => ({ messageId: "1" })) }

            expect(await sendMailSafely(transporter, MAIL, { logger: createLogger() })).toBe(true)
            expect(transporter.sendMail).toHaveBeenCalledExactlyOnceWith(MAIL)
        })

        test("It should log a failure naming the subject and resolve false instead of rejecting", async () => {
            const error = new Error("Connection refused")
            const logger = createLogger()
            const transporter = { sendMail: vi.fn(() => Promise.reject(error)) }

            expect(await sendMailSafely(transporter, MAIL, { logger })).toBe(false)
            expect(logger.error).toHaveBeenCalledExactlyOnceWith('Failed to send the "Email Verification" email', {
                data: error,
            })
        })

        test("It should resolve false when sending throws synchronously", async () => {
            const logger = createLogger()
            const transporter = {
                sendMail: vi.fn(() => {
                    throw new Error("Invalid address")
                }),
            }

            expect(await sendMailSafely(transporter, { to: "nobody" }, { logger })).toBe(false)
            expect(logger.error).toHaveBeenCalledWith("Failed to send an email", { data: expect.any(Error) })
        })

        test("It should log the given error message", async () => {
            const logger = createLogger()
            const transporter = { sendMail: vi.fn(() => Promise.reject(new Error("Timeout"))) }

            await sendMailSafely(transporter, MAIL, {
                errorMessage: "Failed to send a verification email",
                logger,
            })

            expect(logger.error).toHaveBeenCalledWith("Failed to send a verification email", {
                data: expect.any(Error),
            })
        })

        test("It should leave no unhandled rejection when left unawaited", async () => {
            const unhandledRejection = vi.fn()
            process.on("unhandledRejection", unhandledRejection)

            const transporter = { sendMail: vi.fn(() => Promise.reject(new Error("Timeout"))) }
            void sendMailSafely(transporter, MAIL, { logger: createLogger() })

            await new Promise(resolve => setTimeout(resolve, 10))
            process.off("unhandledRejection", unhandledRejection)

            expect(unhandledRejection).not.toHaveBeenCalled()
        })

        test("It should log failures through nextLogger by default", async () => {
            const errorSpy = vi.spyOn(nextLogger, "error").mockImplementation(() => undefined)
            const transporter = { sendMail: vi.fn(() => Promise.reject(new Error("Timeout"))) }

            await sendMailSafely(transporter, MAIL)

            expect(errorSpy).toHaveBeenCalledOnce()
        })
    })
})
