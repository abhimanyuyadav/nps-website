import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET as health } from "@/app/api/health/route";
import { POST as admissions } from "@/app/api/forms/admissions/route";
import { POST as contact } from "@/app/api/forms/contact/route";
import { POST as events } from "@/app/api/forms/events/route";
import { POST as newsletter } from "@/app/api/forms/newsletter/route";
import { POST as school } from "@/app/api/forms/school/route";
import { getPublicFormConfiguration, hasPublicFormConfiguration } from "@/lib/server/form-configuration";
import { verifyTurnstile } from "@/lib/server/public-forms";

const submit = vi.hoisted(() => vi.fn());
vi.mock("convex/nextjs", () => ({ fetchAction: submit }));
const siteverify = vi.fn();
const hostname = "school.test";
const endpoint = "https://" + hostname + "/api/forms/";

beforeEach(() => {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://" + hostname);
  vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://school-test.convex.cloud");
  vi.stubEnv("NEXT_PUBLIC_CONVEX_SITE_URL", "https://school-test.convex.site");
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_live_fixture");
  vi.stubEnv("CLERK_SECRET_KEY", "sk_live_fixture");
  for (const name of ["FORM_SERVICE_SECRET", "REQUEST_FINGERPRINT_SECRET", "ASSISTANT_SERVICE_SECRET"])
    vi.stubEnv(name, "test fixture used only inside this process");
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "widget-fixture");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "private-fixture");
  vi.stubGlobal("fetch", siteverify);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

it.each([
  ["widget-fixture", ""],
  ["", "private-fixture"],
  ["", ""],
  ["widget-fixture", "   "],
  ["   ", "private-fixture"],
])("keeps readiness and form availability consistent for incomplete keys (%#)", async (site, secret) => {
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", site);
  vi.stubEnv("TURNSTILE_SECRET_KEY", secret);
  const response = health();
  expect(response.status).toBe(503);
  expect((await response.json()).configuration.turnstile).toBe(false);
  expect(hasPublicFormConfiguration()).toBe(false);
  expect(getPublicFormConfiguration()).not.toBeNull(); // Also used by the separate photo services.
  expect(await verifyTurnstile(undefined, new NextRequest(endpoint), "contact")).toBe(false);
  expect(siteverify).not.toHaveBeenCalled();
});

it.each([admissions, contact, events, newsletter, school])(
  "stops form handler %# before writing when only the widget is configured",
  async (post) => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    const response = await post(new NextRequest(endpoint, { method: "POST", body: "{}" }));
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(submit).not.toHaveBeenCalled();
    expect(siteverify).not.toHaveBeenCalled();
  },
);

it("does not send a valid newsletter signup to Convex when server verification is missing", async () => {
  vi.stubEnv("TURNSTILE_SECRET_KEY", undefined);
  const result = await newsletter(
    new NextRequest(endpoint + "newsletter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "test@example.org", consent: true }),
    }),
  );
  expect(submit).not.toHaveBeenCalled();
  expect(result.status).toBe(503);
});

it("accepts a verified newsletter request and keeps the server key out of health", async () => {
  const response = health();
  expect(response.status).toBe(200);
  expect(await response.text()).not.toContain("private-fixture");
  siteverify.mockResolvedValue(Response.json({ success: true, hostname, action: "newsletter" }));
  const result = await newsletter(
    new NextRequest(endpoint + "newsletter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "test@example.org", consent: true, captchaToken: "fixture" }),
    }),
  );
  expect(result.status).toBe(201);
  expect(siteverify).toHaveBeenCalledTimes(1);
  expect(submit).toHaveBeenCalledTimes(1);
});

it.each(["contact", "admission-enquiry", "school-form", "event-registration", "newsletter"])(
  "requires a valid token, action and host for %s",
  async (action) => {
    const request = new NextRequest(endpoint);
    expect(await verifyTurnstile("", request, action)).toBe(false);
    expect(siteverify).not.toHaveBeenCalled();
    for (const result of [
      { success: false, hostname, action },
      { success: "false", hostname, action },
      { success: true, hostname, action: "other" },
      { success: true, hostname: "elsewhere.test", action },
    ]) {
      siteverify.mockResolvedValueOnce(Response.json(result));
      expect(await verifyTurnstile("fixture", request, action)).toBe(false);
    }
    siteverify.mockRejectedValueOnce(new Error("offline"));
    expect(await verifyTurnstile("fixture", request, action)).toBe(false);
    siteverify.mockResolvedValueOnce(Response.json({ success: true, hostname, action }));
    expect(await verifyTurnstile("fixture", request, action)).toBe(true);
  },
);

it("keeps local development available when both optional keys are absent", async () => {
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", undefined);
  vi.stubEnv("TURNSTILE_SECRET_KEY", undefined);
  expect(hasPublicFormConfiguration()).toBe(true);
  expect(await verifyTurnstile(undefined, new NextRequest(endpoint), "contact")).toBe(true);
  expect(siteverify).not.toHaveBeenCalled();
});
