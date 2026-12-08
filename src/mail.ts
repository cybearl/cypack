import {
    createSmtpTransporter,
    type SendMailSafelyOptions,
    type SmtpTransporterOptions,
    sendMailSafely,
} from "@/mail/smtp"

export type {
    // SMTP
    SendMailSafelyOptions,
    SmtpTransporterOptions,
}
export {
    // SMTP
    createSmtpTransporter,
    sendMailSafely,
}
