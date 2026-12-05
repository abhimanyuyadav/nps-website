// Only the static chooser and initial forms are anonymous. Clerk owns provider
// callbacks, session cookies (including suffixed names) and all potential staff sessions.
export function publicSignIn(request: Request): "anonymous" | "canonical" | "clerk" {
  const url = new URL(request.url);
  if (
    !["GET", "HEAD"].includes(request.method) ||
    request.headers.has("authorization") ||
    request.headers.has("rsc")
  )
    return "clerk";
  const cookies = (request.headers.get("cookie") ?? "").split(";");
  const possibleSession = cookies.some((cookie) => /^(?:__|clerk)/i.test(cookie.trim()));
  const keys = [...url.searchParams.keys()];
  if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) {
    // No credentials means no private HTML. Do not start a Clerk development
    // handshake: clients discarding cookies would repeat it indefinitely.
    const callback = keys.some((key) => /^(?:__|clerk)/i.test(key));
    return possibleSession || callback ? "clerk" : "canonical";
  }
  if (url.pathname !== "/sign-in") return "clerk";
  if (keys.length && keys.every((key) => /^utm_[a-z]+$/.test(key))) return "canonical";
  if (!["", "?staff-method=email", "?staff-method=provider", "?staff-method=recover"].includes(url.search))
    return "clerk";
  return possibleSession ? "clerk" : "anonymous";
}
