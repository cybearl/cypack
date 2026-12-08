import nodemailer, { type SendMailOptions, type Transporter } from "nodemailer"
import type SMTPTransport from "nodemailer/lib/smtp-transport"
import { type NextLoggerInstance, nextLogger } from "@/main/nextLogger"

/**
 * The options of `createSmtpTransporter`, the credentials being optional so that an app's
 * environment variables can be passed as they are.
 */
export type SmtpTransporterOptions = {
    /**
     * The host of the SMTP server (optional, nodemailer defaults to "localhost").
     */
    host?: string

    /**
     * The port of the SMTP server.
     */
    port: number

    /**
     * The username to authenticate with (optional, no authentication without it).
     */
    user?: string

    /**
     * The password to authenticate with (optional).
     */
    password?: string

    /**
     * Whether to connect over TLS from the start, rather than upgrading the connection with STARTTLS
     * (optional, defaults to `true` on port 465 only).
     */
    secure?: boolean

    /**
     * The sender used by the emails that don't set their own `from` (optional).
     */
    from?: SendMailOptions["from"]
}

/**
 * The options of `sendMailSafely`.
 */
export type SendMailSafelyOptions = {
    /**
     * The message logged along with the error when the email can't be sent
     * (optional, defaults to one naming the email's subject).
     */
    errorMessage?: string

    /**
     * The logger a failure is reported to (optional, defaults to `nextLogger`).
     */
    logger?: Pick<NextLoggerInstance, "error">
}

/**
 * Creates a nodemailer SMTP transporter, using TLS from the start on port 465 and STARTTLS on any other port
 * unless `secure` says otherwise.
 * @param options The SMTP server, its credentials, and the default sender.
 * @returns The transporter.
 */
export function createSmtpTransporter(
    options: SmtpTransporterOptions,
): Transporter<SMTPTransport.SentMessageInfo, SMTPTransport.Options> {
    return nodemailer.createTransport(
        {
            host: options.host,
            port: options.port,
            secure: options.secure ?? options.port === 465,
            auth: options.user
                ? {
                      user: options.user,
                      pass: options.password,
                  }
                : undefined,
        },
        options.from ? { from: options.from } : undefined,
    )
}

/**
 * Sends an email and never rejects: a failure is logged and resolves `false`, so the call can be left
 * unawaited (e.g. to avoid timing attacks) without an unhandled rejection, or awaited to act on the result.
 * @param transporter The transporter to send the email with.
 * @param mail The email.
 * @param options How a failure is reported (optional).
 * @returns Whether the email has been sent.
 */
export async function sendMailSafely(
    transporter: Pick<Transporter<any, any>, "sendMail">,
    mail: SendMailOptions,
    options?: SendMailSafelyOptions,
): Promise<boolean> {
    try {
        await transporter.sendMail(mail)
        return true
    } catch (error) {
        const logger = options?.logger ?? nextLogger
        const defaultMessage = mail.subject ? `Failed to send the "${mail.subject}" email` : "Failed to send an email"

        logger.error(options?.errorMessage ?? defaultMessage, { data: error })

        return false
    }
}
