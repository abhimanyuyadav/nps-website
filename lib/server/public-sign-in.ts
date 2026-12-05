// Only the static chooser and initial forms are anonymous. Clerk owns provider
// callbacks, session cookies (including suffixed names) and every admin request.
export function publicSignIn(request: Request): "anonymous" | "canonical" | "clerk" {
  const url = new URL(request.url);
  if (
    !["GET", "HEAD"].includes(request.method) ||
    url.pathname !== "/sign-in" ||
    request.headers.has("authorization") ||
    request.headers.has("rsc")
  )
    return "clerk";
  const keys = [...url.searchParams.keys()];
  if (keys.length && keys.every((key) => /^utm_[a-z]+$/.test(key))) return "canonical";
  if (!["", "?staff-method=email", "?staff-method=provider", "?staff-method=recover"].includes(url.search))
    return "clerk";
  const cookies = (request.headers.get("cookie") ?? "").split(";");
  return cookies.some((cookie) => /^(?:__|clerk)/i.test(cookie.trim())) ? "clerk" : "anonymous";
}
