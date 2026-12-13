import type { ActionCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import { isConfiguredSecret } from "./secrets";
import { notificationWebhookUrl } from "./notificationUrl";

export async function digestCode(value: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, "0")).join("");
}

// The mail-key route seals 13–183 ASCII bytes with a 12-byte IV and 16-byte tag.
// This only validates the encoding. The mail service checks authenticity on use.
export function hasMailEnvelope(value?: string): boolean {
  return !!value && value.length >= 55 && value.length <= 282 &&
    value.length % 4 !== 1 && /^[A-Za-z0-9_-]+$/.test(value);
}

function accountMailTransport() {
  const secret = process.env.NOTIFICATION_WEBHOOK_SECRET?.trim();
  if (!isConfiguredSecret(secret) || process.env.SCHOOL_MAIL_TRANSPORT !== "python") return null;
  try {
    const url = notificationWebhookUrl(process.env.NOTIFICATION_WEBHOOK_URL ?? "");
    if (new URL(url).origin !== new URL(process.env.SITE_URL ?? "").origin) return null;
    return { url, secret };
  } catch {
    return null;
  }
}

export function accountMailConfigured(settings: { sender: string; sealedKey?: string } | null) {
  return Boolean(settings?.sender && hasMailEnvelope(settings.sealedKey) && accountMailTransport());
}

// Gmail is opt-in for security notifications only. Never enable the form queue
// or student account emails just because the alert sender is configured.
export function securityMailConfigured(settings: { sender: string; sealedKey?: string } | null) {
  return process.env.SECURITY_MAIL_PROVIDER === "gmail"
    ? !!accountMailTransport()
    : accountMailConfigured(settings);
}

// Send directly from an action. Never put account links or codes in the jobs table.
export async function accountMail(
  ctx: Pick<ActionCtx, "runQuery">,
  type: "student_verify" | "student_reset" | "security_test" | "security_change",
  recipient: string,
  token: string,
  id: string = crypto.randomUUID(),
): Promise<void> {
  const transport = accountMailTransport();
  const gmail = (type === "security_test" || type === "security_change") &&
    process.env.SECURITY_MAIL_PROVIDER === "gmail";
  if (!transport) throw new Error("School mail is not connected.");
  const settings = gmail ? null : await ctx.runQuery(internal.schoolForms.mailConnection, {});
  if (!gmail && (!settings?.sender || !hasMailEnvelope(settings.sealedKey)))
    throw new Error("School mail is not connected.");
  const { url, secret } = transport;
  const result = await fetch(url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    headers: { "Content-Type": "application/json", authorization: "Bearer " + secret },
    body: JSON.stringify({
      type,
      recipient,
      idempotencyKey: type + ":" + id,
      data: { token },
      mail: settings ? { sender: settings.sender, sealedKey: settings.sealedKey } : { provider: "gmail" },
    }),
  });
  if (result.status !== 204) throw new Error("School mail was not accepted.");
}
