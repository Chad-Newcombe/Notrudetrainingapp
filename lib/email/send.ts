import "server-only";
import type { Email } from "./render";

/** Whether the server can send email: a Resend API key and a verified from address. */
export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

/** Sends through Resend's API. Returns false, without throwing, when email isn't set up or Resend refuses. */
export async function sendEmail(to: string, email: Email): Promise<boolean> {
  if (!emailConfigured()) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject: email.subject, html: email.html, text: email.text }),
  }).catch((error: unknown) => { console.error("email send failed", error); return null; });
  if (!response?.ok) console.error("email refused", response?.status, await response?.text().catch(() => ""));
  return Boolean(response?.ok);
}
