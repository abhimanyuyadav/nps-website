import { expect, it } from "vitest";
import { publicSignIn } from "@/lib/server/public-sign-in";

it("keeps anonymous chooser requests out of the Clerk handshake", () => {
  const check = (path: string, cookie = "theme=light", method = "GET") =>
    publicSignIn(new Request("https://school.example" + path, { method, headers: { cookie } }));
  expect(check("/sign-in")).toBe("anonymous");
  expect(check("/sign-in?staff-method=email")).toBe("anonymous");
  expect(check("/sign-in?utm_source=scan")).toBe("canonical");
  for (const path of [
    "/sign-in/google-callback",
    "/sign-in?staff-method=google",
    "/sign-in?__clerk_handshake=x&utm_source=scan",
  ])
    expect(check(path)).toBe("clerk");
  expect(check("/sign-in", "theme=light; __session_test=abc")).toBe("clerk");
  expect(check("/sign-in", "", "POST")).toBe("clerk");
  for (const key of ["authorization", "rsc"])
    expect(publicSignIn(new Request("https://school.example/sign-in", { headers: { [key]: "1" } }))).toBe(
      "clerk",
    );
});

it.each(["GET", "HEAD"])("ends a cookieless staff %s at public sign-in", (method) => {
  for (const path of ["/admin", "/admin/users", "/admin/users?next=https://example.org"]) {
    for (const cookie of ["", "theme=light"]) {
      const req = (path: string) =>
        new Request("https://school.example" + path, { method, headers: { cookie } });
      expect(publicSignIn(req(path))).toBe("canonical");
      expect(publicSignIn(req("/sign-in"))).toBe("anonymous");
    }
  }
});

it("does not admit staff requests as anonymous or intercept Clerk verification", () => {
  const req = (path = "/admin/users", options: RequestInit = {}) =>
    new Request("https://school.example" + path, options);
  for (const cookie of [
    "__session=invalid",
    "__session_school=invalid",
    "__client_uat=1",
    "__clerk_db_jwt=x",
  ])
    expect(publicSignIn(req(undefined, { headers: { cookie } }))).toBe("clerk");
  for (const header of ["authorization", "rsc"])
    expect(publicSignIn(req(undefined, { headers: { [header]: "1" } }))).toBe("clerk");
  expect(publicSignIn(req(undefined, { method: "POST" }))).toBe("clerk");
  expect(publicSignIn(req("/admin?__clerk_handshake=x"))).toBe("clerk");
  expect(publicSignIn(req("/administrator"))).toBe("clerk");
});
