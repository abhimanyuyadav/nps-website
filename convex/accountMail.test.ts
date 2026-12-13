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
      sealedKey: "A".repeat(64),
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

it("invalidates a failed test code without logging the code or address", async () => {
  const t = await setup();
  const admin = t.withIdentity({ subject: "admin" });
  const email = "alert@example.test";
  await admin.mutation(api.admin.setSecurityInbox, { email });
  send.mockResolvedValueOnce(new Response(null, { status: 503 }));
  expect(await admin.action(api.admin.testSecurityInbox, {})).toBe(false);
  const code = sent("security_test").data.token;
  expect(await admin.query(api.admin.securityMailStatus, {})).toMatchObject({
    awaiting: false, verified: false, expiresAt: null,
  });
  expect(await admin.mutation(api.admin.confirmSecurityInbox, { code })).toBe(false);
  const logs = await t.run(ctx => ctx.db.query("auditLogs").collect());
  expect(logs.some(entry => entry.action === "security.test_failed")).toBe(true);
  expect(JSON.stringify(logs)).not.toContain(code);
  expect(JSON.stringify(logs)).not.toContain(email);
});

it("does not clear a newer code when a previous attempt fails late", async () => {
  const t = await setup();
  const admin = t.withIdentity({ subject: "admin" });
  await admin.mutation(api.admin.setSecurityInbox, { email: "alerts@example.test" });
  await admin.mutation(internal.admin.prepareSecurityTest, { digest: "older-request" });
  await admin.action(api.admin.testSecurityInbox, {});
  await t.mutation(internal.admin.clearFailedSecurityTest, { digest: "older-request" });
  expect((await admin.query(api.admin.securityMailStatus, {})).awaiting).toBe(true);
  expect(await admin.mutation(api.admin.confirmSecurityInbox, { code: sent("security_test").data.token })).toBe(true);
});

it("stops showing pending confirmation at the expiry deadline", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const t = await setup();
  const admin = t.withIdentity({ subject: "admin" });
  await admin.mutation(api.admin.setSecurityInbox, { email: "alerts@example.test" });
  await admin.action(api.admin.testSecurityInbox, {});
  const status = await admin.query(api.admin.securityMailStatus, {});
  expect(status.awaiting).toBe(true);
  vi.setSystemTime(status.expiresAt! + 1);
  expect((await admin.query(api.admin.securityMailStatus, {})).awaiting).toBe(false);
  expect(await admin.mutation(api.admin.confirmSecurityInbox, { code: sent("security_test").data.token })).toBe(false);
});

it("does not start a test without the configured school mail connection", async () => {
  const t = await setup();
  const admin = t.withIdentity({ subject: "admin" });
  await admin.mutation(api.admin.setSecurityInbox, { email: "alerts@example.test" });
  for (const [key, value] of [
    ["SCHOOL_MAIL_TRANSPORT", ""],
    ["NOTIFICATION_WEBHOOK_SECRET", ""],
    ["SITE_URL", "https://other.example.test"],
    ["NOTIFICATION_WEBHOOK_ALLOWED_HOSTS", ""],
  ]) {
    const previous = process.env[key];
    vi.stubEnv(key, value);
    expect((await admin.query(api.admin.securityMailStatus, {})).connected).toBe(false);
    await expect(admin.action(api.admin.testSecurityInbox, {})).rejects.toThrow("email settings");
    vi.stubEnv(key, previous);
  }
  expect(send).not.toHaveBeenCalled();
  expect((await admin.query(api.admin.securityMailStatus, {})).connected).toBe(true);
});

it("keeps the existing key on address edits and audits changes without email or key values", async () => {
  const t = await setup();
  const admin = t.withIdentity({ subject: "admin" });
  const addresses = { sender: "office@example.test", staff: "team@example.test" };
  const save = api.schoolForms.saveMail;
  await expect(t.mutation(save, addresses)).rejects.toThrow();
  for (const sealedKey of ["", "short", "A".repeat(65), "A".repeat(283), "+".repeat(64)]) {
    await expect(admin.mutation(save, { ...addresses, sealedKey })).rejects.toThrow("email key");
  }
  await admin.mutation(save, addresses);
  await admin.mutation(save, addresses);
  expect((await t.query(internal.schoolForms.mailConnection, {}))?.sealedKey).toBe("A".repeat(64));
  const replacement = "B".repeat(64);
  await admin.mutation(save, { ...addresses, sealedKey: replacement });
  expect(await admin.query(api.schoolForms.mailSettings, {})).toEqual({ ...addresses, hasKey: true });
  const logs = await t.run(ctx => ctx.db.query("auditLogs").collect());
  expect(logs).toHaveLength(2);
  expect(logs.map(entry => entry.metadata?.keyChanged)).toEqual(["false", "true"]);
  expect(logs[0].actorId).toBeTruthy();
  expect(JSON.stringify(logs)).not.toContain(replacement);
  expect(JSON.stringify(logs)).not.toContain("@example.test");
});

it("confirms each security inbox separately and sends one distinct alert to each verified recipient", async () => {
  const t = await setup();
  const admin = t.withIdentity({ subject: "admin" });
  const second = { secondary: true } as const;
  const firstEmail = "first@example.test";
  const otherEmail = "second@example.test";
  await admin.mutation(api.admin.setSecurityInbox, { email: firstEmail });
  await expect(admin.mutation(api.admin.setSecurityInbox, { ...second, email: firstEmail.toUpperCase() }))
    .rejects.toThrow(/already used/);
  await admin.mutation(api.admin.setSecurityInbox, { ...second, email: otherEmail });
  await admin.action(api.admin.testSecurityInbox, {});
  await admin.action(api.admin.testSecurityInbox, second);
  const messages = () => send.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
  const first = messages().find(m => m.recipient === firstEmail).data.token;
  const other = messages().find(m => m.recipient === otherEmail).data.token;
  expect(await admin.mutation(api.admin.confirmSecurityInbox, { ...second, code: first })).toBe(false);
  expect(await admin.mutation(api.admin.confirmSecurityInbox, { code: first })).toBe(true);
  vi.useFakeTimers();
  async function change() {
    send.mockClear();
    await t.run(ctx => writeAudit(ctx, null, {
      action: "user.updated", entityType: "users", summary: "sample staff change",
    }));
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    return messages().filter(m => m.type === "security_change");
  }
  expect((await change()).map(m => m.recipient)).toEqual([firstEmail]);
  expect(await admin.mutation(api.admin.confirmSecurityInbox, { ...second, code: other })).toBe(true);
  const both = await change();
  expect(both.map(m => m.recipient).sort()).toEqual([firstEmail, otherEmail]);
  expect(new Set(both.map(m => m.idempotencyKey)).size).toBe(2);
  await admin.mutation(api.admin.setSecurityInbox, { ...second, email: "new@example.test" });
  expect((await admin.query(api.admin.securityMailStatus, second)).verified).toBe(false);
  expect((await change()).map(m => m.recipient)).toEqual([firstEmail]);
  await admin.mutation(api.admin.setSecurityInbox, { ...second, email: "" });
  expect(await admin.query(api.admin.getSecurityInbox, second)).toBe("");
  expect(await admin.query(api.admin.getSecurityInbox, {})).toBe(firstEmail);
});

it("uses Gmail for two security contacts without enabling general school email", async () => {
  const t = await setup();
  const admin = t.withIdentity({ subject: "admin" });
  vi.stubEnv("SECURITY_MAIL_PROVIDER", "gmail");
  await t.run(async ctx => {
    const settings = await ctx.db.query("schoolMail").unique();
    await ctx.db.patch("schoolMail", settings!._id, { sealedKey: undefined });
  });
  for (const [index, email] of ["a@example.test", "b@example.test"].entries()) {
    const slot = index ? { secondary: true as const } : {};
    await admin.mutation(api.admin.setSecurityInbox, { ...slot, email });
    expect((await admin.query(api.admin.securityMailStatus, slot)).connected).toBe(true);
    send.mockClear();
    expect(await admin.action(api.admin.testSecurityInbox, slot)).toBe(true);
    const test = sent("security_test");
    expect(test.mail).toEqual({ provider: "gmail" });
    expect(test.recipient).toBe(email);
    expect(await admin.mutation(api.admin.confirmSecurityInbox, { ...slot, code: test.data.token })).toBe(true);
  }
  vi.useFakeTimers();
  send.mockClear();
  await t.run(ctx => writeAudit(ctx, null, {
    action: "user.updated", entityType: "users", summary: "sample only",
  }));
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(send).toHaveBeenCalledTimes(2);
  const messages = send.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
  expect(messages.map(m => m.recipient).sort()).toEqual(["a@example.test", "b@example.test"]);
  for (const msg of messages) {
    expect(msg.type).toBe("security_change");
    expect(msg.mail).toEqual({ provider: "gmail" });
  }
  expect((await admin.query(api.schoolForms.mailSettings, {}))?.hasKey).toBe(false);
  const { accountMail } = await import("./lib/securityMail");
  await t.run(async ctx => {
    await expect(accountMail(ctx, "student_verify", "student@example.test", "sample"))
      .rejects.toThrow(/not connected/);
  });
  expect(send).toHaveBeenCalledTimes(2);
  vi.stubEnv("NOTIFICATION_WEBHOOK_SECRET", "");
  expect((await admin.query(api.admin.securityMailStatus, {})).connected).toBe(false);
});
