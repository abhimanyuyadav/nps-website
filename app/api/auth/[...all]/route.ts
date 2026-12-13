import { studentAuthHandler } from "@/lib/auth/student-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  // The public header checks on every navigation. A guest with no credentials
  // cannot have a session. Keep those lookups out of the shared auth quota.
  if (
    url.pathname === "/api/auth/get-session" &&
    !url.search &&
    !request.headers.has("cookie") &&
    !request.headers.has("authorization")
  ) {
    return Response.json(null, {
      headers: { "Cache-Control": "private, no-store", Vary: "Cookie, Authorization" },
    });
  }
  return studentAuthHandler.GET(request);
}

export const POST = studentAuthHandler.POST;
