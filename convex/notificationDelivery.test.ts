import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";

const callback = "https://mail.example.test/school-callback";
const send = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv("NOTIFICATION_WEBHOOK_URL", callback);
  vi.stubEnv("NOTIFICATION_WEBHOOK_SECRET", "synthetic-notification-fixture-".repeat(2));
  vi.stubEnv("NOTIFICATION_WEBHOOK_ALLOWED_HOSTS", " mail.example.test. ");
  vi.stubEnv("SCHOOL_MAIL_TRANSPORT", "");
  send.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", send);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function processAlert() {
  const t = convexTest(schema, modules);
  const jobId = await t.run(async (ctx) => {
    const now = Date.now();
    await ctx.db.insert("schoolMail", {
      sender: "office@example.test",
      staff: "head@example.test",
      sealedKey: "synthetic-envelope",
      updatedAt: now,
    });
    const contactId = await ctx.db.insert("contacts", {
      idempotencyKey: "contact-fixture",
      ticketNumber: "NPS-C-SAMPLE",
      name: "Fixture sender",
      email: "sender@example.test",
      subject: "Fixture subject",
      message: "Fixture private message",
      consentToContact: true,
      status: "new",
      createdAt: now,
      updatedAt: now,
    });
    return ctx.db.insert("jobs", {
      type: "contact_staff_alert",
      status: "queued",
      idempotencyKey: "alert-fixture",
      payload: { entityType: "contacts", entityId: contactId, template: "contact-staff-alert" },
      attempts: 0,
      maxAttempts: 1,
      runAt: now,
      createdAt: now,
      updatedAt: now,
    });
  });
  await t.action(internal.jobs.processOne, { jobId });
  return t.run((ctx) => ctx.db.get("jobs", jobId));
}

it.each([undefined, "", " , ", "other.example.test"])(
  "requires an explicitly allowed destination (%s)",
  async (hosts) => {
    vi.stubEnv("NOTIFICATION_WEBHOOK_ALLOWED_HOSTS", hosts);
    expect(await processAlert()).toMatchObject({
      status: "dead",
      lastError: expect.stringContaining("not allowlisted"),
    });
    expect(send).not.toHaveBeenCalled();
  },
);

it("minimizes the built-in staff alert at the outgoing HTTP boundary", async () => {
  vi.stubEnv("SCHOOL_MAIL_TRANSPORT", "python");
  expect(await processAlert()).toMatchObject({ status: "succeeded" });
  expect(send).toHaveBeenCalledTimes(1);
  const [url, init] = send.mock.calls[0];
  expect(url).toBe(callback);
  expect(init?.redirect).toBe("error");
  expect(JSON.parse(String(init?.body))).toEqual({
    version: 1,
    type: "contact_staff_alert",
    idempotencyKey: "alert-fixture",
    data: { ticketNumber: "NPS-C-SAMPLE" },
    mail: { sender: "office@example.test", staff: "head@example.test", sealedKey: "synthetic-envelope" },
  });
});

it("preserves the custom callback's payload and excludes built-in mail settings", async () => {
  expect(await processAlert()).toMatchObject({ status: "succeeded" });
  const payload = JSON.parse(String(send.mock.calls[0][1]?.body));
  expect(payload.template).toBe("contact-staff-alert");
  expect(payload.data).toMatchObject({ email: "sender@example.test", message: "Fixture private message" });
  expect(payload).not.toHaveProperty("mail");
});

it("keeps receiver text out of stored errors", async () => {
  const response = new Response("fixture-private-body", { status: 503 });
  const read = vi.spyOn(response, "text");
  send.mockResolvedValue(response);
  expect(await processAlert()).toMatchObject({ lastError: "RETRYABLE: webhook returned 503." });
  expect(read).not.toHaveBeenCalled();
});

it.each(["contact", "admission"] as const)("queues both %s notifications once on a fresh database", async (kind) => {
  vi.useFakeTimers();
  try {
    const t = convexTest(schema, modules);
    vi.stubEnv("SCHOOL_CONTENT_URL", "https://school.example.test");
    const fields = { fingerprint: "sample-form-browser", idempotencyKey: "sample-submission" };
    const submit = () => kind === "contact"
      ? t.mutation(internal.forms.submitContact, {
          ...fields, name: "Sample sender", email: "sample@example.test",
          subject: "School hours", message: "When does school start?", consentToContact: true,
        })
      : t.mutation(internal.forms.submitAdmission, {
          ...fields, academicYear: "2083", desiredGrade: "6", consent: true,
          student: { firstName: "Sample", lastName: "Student", dateOfBirth: Date.UTC(2014, 0, 1) },
          guardian: { name: "Sample guardian", relationship: "Parent", email: "sample@example.test",
            phone: "0000000000", address: "Sample address" },
        });
    const first = await submit();
    expect(await submit()).toEqual(first);
    const jobs = await t.run(ctx => ctx.db.query("jobs").collect());
    expect(jobs.map(job => job.type).sort()).toEqual([kind + "_receipt", kind + "_staff_alert"]);
    const counters = await t.run(ctx => ctx.db.query("counters").collect());
    for (const key of ["jobs:total", "jobs:status:queued"]) {
      expect(counters.filter(row => row.key === key).map(row => row.value)).toEqual([2]);
    }
    expect(send).not.toHaveBeenCalled();
  } finally {
    vi.clearAllTimers();
    vi.useRealTimers();
  }
});

it.each(["new", "old", "invalid", "disabled"] as const)("guards the Gmail cutover for %s jobs", async (mode) => {
  vi.useFakeTimers();
  try {
    const t = convexTest(schema, modules);
    vi.stubEnv("SCHOOL_MAIL_TRANSPORT", "python");
    const cutover = Date.now() + (mode === "old" ? 1000 : -1000);
    vi.stubEnv("FORM_GMAIL_START_MS", mode === "disabled" ? "" : mode === "invalid" ? "0" : String(cutover));
    await t.run(ctx => ctx.db.insert("schoolMail", {
      sender: "office@example.test", staff: "head@example.test", updatedAt: Date.now(),
    }));
    const sample = { fingerprint: "sample-browser", email: "parent@example.test" };
    await t.mutation(internal.forms.submitContact, {
      ...sample, name: "Test visitor", subject: "Hello school", message: "Private test content",
      consentToContact: true, idempotencyKey: "sample-contact",
    });
    for (const suffix of ["first", "second"]) {
      await t.mutation(internal.forms.subscribeNewsletter, {
        ...sample, consent: true, idempotencyKey: "subscribe-" + suffix,
        confirmationToken: "confirmation-" + suffix, unsubscribeToken: "unsubscribe-" + suffix,
      });
    }
    const jobs = await t.run(ctx => ctx.db.query("jobs").collect());
    expect(jobs).toHaveLength(4);
    for (const job of jobs) await t.action(internal.jobs.processOne, { jobId: job._id });
    if (mode !== "new") {
      expect(send).not.toHaveBeenCalled();
      const held = await t.run(ctx => ctx.db.query("jobs").collect());
      expect(held.every(job => job.attempts === 0 && job.status === "queued")).toBe(true);
      return;
    }
    const sent = send.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(sent.map(item => item.type).sort()).toEqual(["contact_receipt", "contact_staff_alert", "newsletter_confirmation"]);
    for (const item of sent) {
      expect(item.mail.provider).toBe("gmail_forms");
      expect(item.mail).not.toHaveProperty("sealedKey");
      expect(JSON.stringify(item)).not.toContain("Private test content");
      if (item.type === "contact_staff_alert") {
        expect(item.mail.staff).toBe("head@example.test");
        expect(item.recipient).toBeUndefined();
      } else expect(item.recipient).toBe(sample.email);
    }
    expect(sent.find(item => item.type === "newsletter_confirmation").data).toEqual({ confirmationToken: "confirmation-second" });
  } finally {
    vi.clearAllTimers();
    vi.useRealTimers();
  }
});
