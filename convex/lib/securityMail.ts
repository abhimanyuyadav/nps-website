import type { ActionCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import { isConfiguredSecret } from "./secrets";
import { notificationWebhookUrl } from "./notificationUrl";

export async function digestCode(value: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, "0")).join("");
}

// Send directly from an action. Never put account links or codes in the jobs table.
export async function accountMail(
  ctx: Pick<ActionCtx, "runQuery">,
  type: "student_verify" | "student_reset" | "security_test" | "security_change",
  recipient: string,
  token: string,
  id: string = crypto.randomUUID(),
): Promise<void> {
  const secret = process.env.NOTIFICATION_WEBHOOK_SECRET?.trim();
  const url = notificationWebhookUrl(process.env.NOTIFICATION_WEBHOOK_URL ?? "");
  const settings = await ctx.runQuery(internal.schoolForms.mailConnection, {});
  if (
    !settings?.sender ||
    !settings.sealedKey ||
    !isConfiguredSecret(secret) ||
    process.env.SCHOOL_MAIL_TRANSPORT !== "python" ||
    new URL(url).origin !== new URL(process.env.SITE_URL!).origin
  )
    throw new Error("School mail is not connected.");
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
      mail: { sender: settings.sender, sealedKey: settings.sealedKey },
    }),
  });
  if (result.status !== 204) throw new Error("School mail was not accepted.");
}
