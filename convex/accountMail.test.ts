import betterAuthTest from "@convex-dev/better-auth/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { modules } from "./test.setup";
import schema from "./schema";
import { writeAudit } from "./lib/audit";

const send = vi.fn<typeof fetch>();
const origin = "https://school.example.test";
beforeEach(() => {
  vi.stubEnv("SITE_URL", origin);
  vi.stubEnv("STUDENT_EMAIL_READY", "true");
  vi.stubEnv("SCHOOL_MAIL_TRANSPORT", "python");
  vi.stubEnv("NOTIFICATION_WEBHOOK_URL", origin + "/api/school_mail");
  vi.stubEnv("NOTIFICATION_WEBHOOK_ALLOWED_HOSTS", "school.example.test");
  vi.stubEnv("NOTIFICATION_WEBHOOK_SECRET", "school-only-test-secret-".repeat(2));
  send.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", send);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
async function setup() {
  const t = convexTest(schema, modules);
  betterAuthTest.register(t);
  await t.run(async (ctx) => {
    await ctx.db.insert("schoolMail", {
      sender: "sender@example.test",
      staff: "staff@example.test",
      sealedKey: "fixture",
      updatedAt: 1,
    });
    await ctx.db.insert("users", {
      name: "Admin",
      email: "admin@example.test",
      roles: ["admin"],
      clerkUserId: "admin",
      status: "active",
      createdAt: 1,
      updatedAt: 1,
    });
  });
  return t;
}
function sent(kind: string) {
  const match = send.mock.calls
    .map(([, init]) => JSON.parse(String(init?.body)))
    .find((j) => j.type === kind);
  expect(match?.type).toBe(kind);
  return match;
}
it("verifies the registered email before first login and accepts a reset token once", async () => {
  const t = await setup();
  const post = (path: string, body: object) =>
    t.fetch("/api/auth/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify(body),
    });
  const auth = { email: "sample@example.test", password: "sample-only-password" };
  const result = await post("sign-up/email", { ...auth, name: "Test Writer", termsAccepted: true });
  expect(result.status).toBe(200);
  const verify = sent("student_verify");
  expect(verify.recipient).toBe(auth.email);
  expect((await post("sign-in/email", auth)).status).toBe(403);
  expect(
    (await t.fetch("/api/auth/verify-email?token=" + encodeURIComponent(verify.data.token))).status,
  ).toBe(200);
  expect((await post("sign-in/email", auth)).status).toBe(200);
  const before = send.mock.calls.length;
  expect((await post("request-password-reset", { email: "unknown@example.test" })).status).toBe(200);
  expect(send.mock.calls).toHaveLength(before);
  expect((await post("request-password-reset", { email: auth.email })).status).toBe(200);
  const reset = { token: sent("student_reset").data.token, newPassword: "fixture-only-new-password" };
  expect((await post("reset-password", reset)).status).toBe(200);
  expect((await post("reset-password", reset)).status).toBe(400);
  expect((await post("sign-in/email", auth)).status).toBe(401);
  expect((await post("sign-in/email", { ...auth, password: reset.newPassword })).status).toBe(200);
}, 30000);
it("requires proof of receipt for the current inbox, then alerts without personal data", async () => {
  const t = await setup();
  const admin = t.withIdentity({ subject: "admin", issuer: "https://convex.test" });
  const email = "security@example.test";
  await admin.mutation(api.admin.setSecurityInbox, { email });
  await expect(t.action(api.admin.testSecurityInbox, {})).rejects.toThrow();
  expect(await admin.action(api.admin.testSecurityInbox, {})).toBe(true);
  const code = sent("security_test").data.token;
  expect(await admin.mutation(api.admin.confirmSecurityInbox, { code: "wrong" })).toBe(false);
  expect(await admin.mutation(api.admin.confirmSecurityInbox, { code })).toBe(true);
  expect(await admin.mutation(api.admin.confirmSecurityInbox, { code })).toBe(false);
  const contact = await t.run((ctx) => ctx.db.query("securityAlertContact").unique());
  vi.useFakeTimers();
  await t.run((ctx) =>
    writeAudit(ctx, null, { entityType: "users", action: "user.updated", summary: "private details" }),
  );
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  const change = sent("security_change");
  expect(change.recipient).toBe(email);
  expect(JSON.stringify(change)).not.toContain("private details");
  await admin.mutation(api.admin.setSecurityInbox, { email: "new@example.test" });
  expect((await admin.query(api.admin.securityMailStatus, {})).verified).toBe(false);
  expect(
    await t.query(internal.admin.verifiedContact, { id: contact!._id, version: contact!.verifiedAt! }),
  ).toBeNull();
});
