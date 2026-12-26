// @vitest-environment node
import { NextRequest, type NextFetchEvent } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware: (handler: (auth: unknown, request: NextRequest) => Response) =>
    (request: NextRequest) => handler(async () => ({ userId: null }), request),
}));

describe("production admin script policy", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_fixture");
    vi.stubEnv("CLERK_SECRET_KEY", "fixture");
  });
  afterEach(() => vi.unstubAllEnvs());

  async function render(path: string, session = true) {
    const { proxy } = await import("../proxy");
    const request = new NextRequest("https://school.test" + path, {
      headers: {
        ...(session ? { cookie: "__session=fixture" } : {}),
        "x-nonce": "client-value",
        "content-security-policy": "script-src 'unsafe-inline'",
      },
    });
    const response = await proxy(request, {} as NextFetchEvent);
    if (!response) throw Error("Missing response");
    return response.headers;
  }

  it.each(["/admin", "/admin/users", "/admin/home-sections"])("uses one fresh nonce per %s render", async (path) => {
    const first = await render(path);
    const second = await render(path);
    const nonce = first.get("x-middleware-request-x-nonce");
    expect(nonce).toMatch(/^[0-9a-f]{32}$/);
    expect(second.get("x-middleware-request-x-nonce")).not.toBe(nonce);
    const policy = first.get("content-security-policy")!;
    expect(first.get("x-middleware-request-content-security-policy")).toBe(policy);
    expect(first.get("x-middleware-request-cookie")).toBe("__session=fixture");
    const scripts = policy.split("; ").find((part) => part.startsWith("script-src "))!;
    expect(scripts).toContain(`'nonce-${nonce}'`);
    expect(scripts).not.toMatch(/unsafe-inline|unsafe-eval|client-value/);
    expect(scripts).toContain("https://*.clerk.accounts.dev");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("wss://*.convex.cloud");
    expect(first.get("cache-control")).toContain("no-store");
  });

  it("restricts the staff chooser without applying that policy to Clerk screens", async () => {
    const policy = (await render("/sign-in", false)).get("content-security-policy");
    expect(policy).toContain("script-src 'none'");
    expect(policy).toContain("style-src 'self'; style-src-attr 'none'");
    for (const path of ["/sign-in?staff-method=email", "/sign-in?staff-ui=next"]) {
      expect((await render(path, false)).get("content-security-policy") ?? "").not.toContain("script-src 'none'");
    }
  });

  it("keeps signed-out navigation on the existing sign-in path", async () => {
    const redirect = await render("/admin/users", false);
    expect(redirect.get("location")).toBe("https://school.test/sign-in");
    expect((await render("/sign-in", false)).has("location")).toBe(false);
  });
});
