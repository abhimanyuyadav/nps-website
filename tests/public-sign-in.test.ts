import { expect, it } from "vitest";
import { publicSignIn } from "@/lib/server/public-sign-in";

it("keeps anonymous chooser requests out of the Clerk handshake", () => {
  const check = (path: string, cookie = "theme=light", method = "GET") =>
    publicSignIn(new Request("https://school.example" + path, { method, headers: { cookie } }));
  expect(check("/sign-in")).toBe("anonymous");
  expect(check("/sign-in?staff-method=email")).toBe("anonymous");
  expect(check("/sign-in?utm_source=scan")).toBe("canonical");
  for (const path of [
    "/admin/users",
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
