// Outgoing email over SMTP, shared by sign-in links and notifications.
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "./env";

export type Mail = { to: string; subject: string; text: string };

let transport: Transporter | null | undefined;
/** The SMTP transport, or null when SMTP_URL is unset. */
function mailTransport() {
  return (transport ??= env.smtpUrl
    ? nodemailer.createTransport(env.smtpUrl)
    : null);
}

/** SMTP delivery is configured. */
export function mailConfigured() {
  return Boolean(env.smtpUrl);
}

/** Sends one message over SMTP. Check `mailConfigured()` first. */
export async function sendMail(mail: Mail) {
  const t = mailTransport();
  if (!t) throw Error("Email delivery is not configured.");
  await t.sendMail({ from: env.mailFrom, ...mail });
}

/**
 * Sends a notification. Without SMTP, the local pilot prints it to the
 * terminal like sign-in links; elsewhere it is skipped with a warning.
 */
export async function deliver(mail: Mail) {
  if (mailConfigured()) return sendMail(mail);
  if (env.localDemo)
    console.log(
      `\nLocal email for ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n`,
    );
  else
    console.warn(
      `Email delivery is not configured; skipped "${mail.subject}" for ${mail.to}.`,
    );
}
