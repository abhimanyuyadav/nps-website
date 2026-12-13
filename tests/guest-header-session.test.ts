import { beforeEach, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/auth/[...all]/route";

const provider = vi.hoisted(() => ({
  GET: vi.fn(async () => new Response(null, { status: 429 })),
  POST: vi.fn(async () => new Response(null, { status: 401 })),
}));
vi.mock("@/lib/auth/student-server", () => ({ studentAuthHandler: provider }));
beforeEach(() => vi.clearAllMocks());

const base = "https://school.test/api/auth/";
it("answers repeated anonymous header checks locally without caching or using the login quota", async () => {
  for (let i = 0; i < 35; i++) {
    const res = await GET(new Request(base + "get-session"));
    expect(res.status).toBe(200);
    expect(await res.json()).toBeNull();
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("vary")).toBe("Cookie, Authorization");
  }
  expect(provider.GET).not.toHaveBeenCalled();
});

it("keeps credential checks and all other requests with the existing provider", async () => {
  for (const request of [
    new Request(base + "get-session", { headers: { cookie: "session=test" } }),
    new Request(base + "get-session", { headers: { authorization: "Bearer test" } }),
    new Request(base + "get-session?refresh=true"),
    new Request(base + "other"),
  ]) {
    expect((await GET(request)).status).toBe(429);
    expect(provider.GET).toHaveBeenLastCalledWith(request);
  }
  const login = new Request(base + "sign-in/email", { method: "POST" });
  expect((await POST(login)).status).toBe(401);
  expect(provider.POST).toHaveBeenCalledWith(login);
});
