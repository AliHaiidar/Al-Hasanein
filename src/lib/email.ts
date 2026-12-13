import { logger, serializeError } from "@/lib/logger";

/**
 * Email through Resend's HTTPS API (Railway blocks outgoing SMTP). Env vars:
 *   RESEND_API_KEY  secret key (never logged)
 *   EMAIL_FROM      e.g. "Al-Hasanein <orders@example.com>" (domain verified in Resend)
 * Without them, nothing is sent and a warning is logged. Under NODE_ENV=test nothing reaches
 * the network. Never throws: callers send email after the important work is already saved.
 */
export interface EmailMessage {
  to: string[];
  subject: string;
  text: string;
  html: string;
}

const RESEND_URL = "https://api.resend.com/emails";
const TIMEOUT_MS = 10_000;

export async function sendEmail(message: EmailMessage, purpose: string): Promise<boolean> {
  if (message.to.length === 0) return false;

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    logger.warn("email not sent: not configured", { event: "email.not_configured", purpose });
    return false;
  }
  if (process.env.NODE_ENV === "test") return true;

  try {
    const response = await fetch(RESEND_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to: message.to, subject: message.subject, text: message.text, html: message.html }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      logger.error("email rejected by provider", {
        event: "email.failed",
        purpose,
        http_status: response.status,
        recipients: message.to.length,
      });
      return false;
    }
    logger.info("email sent", { event: "email.sent", purpose, recipients: message.to.length });
    return true;
  } catch (err) {
    logger.error("email send failed", { event: "email.failed", purpose, error: serializeError(err) });
    return false;
  }
}
