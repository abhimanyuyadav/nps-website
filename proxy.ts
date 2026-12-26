import { publicSignIn } from "./lib/server/public-sign-in";
import { schoolContentSecurityPolicy } from "./lib/server/browser-policy";
import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";

const clerkConfigured = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY &&
  !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY.includes("replace") &&
  process.env.CLERK_SECRET_KEY &&
  !process.env.CLERK_SECRET_KEY.includes("replace"),
);

function continueRequest(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname !== "/admin" && !pathname.startsWith("/admin/")) return NextResponse.next();

  // Next reads the request policy to mark the scripts it renders. The browser
  // must receive that same policy. Never reuse a nonce supplied by a client.
  const nonce = crypto.randomUUID().replaceAll("-", "");
  const policy = schoolContentSecurityPolicy("application", undefined, nonce);
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

// Authentication/authorization is enforced by the protected resource itself
// (app/admin/layout.tsx and Convex role checks). Clerk middleware remains here
// to attach verified session state to matching requests.
const clerkProxy = clerkConfigured
  ? clerkMiddleware(async (auth, request) => {
      if (request.nextUrl.pathname === "/sign-in" && !request.nextUrl.search && (await auth()).userId) {
        return NextResponse.redirect(new URL("/admin", request.url));
      }
      return continueRequest(request);
    })
  : null;

export function proxy(request: NextRequest, event: NextFetchEvent) {
  // The public method chooser and initial credential forms contain no session data.
  // Keep all callbacks, provider screens, returning sessions and authenticated admin requests on Clerk.
  if (process.env.NODE_ENV === "production") {
    const mode = publicSignIn(request);
    if (mode === "canonical") {
      return NextResponse.redirect(new URL("/sign-in", request.url), {
        status: 307,
        headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
      });
    }
    if (mode === "anonymous") {
      const response = NextResponse.next();
      if (!request.nextUrl.search) {
        response.headers.set("Content-Security-Policy", schoolContentSecurityPolicy("none"));
      }
      return response;
    }
  }
  return clerkProxy ? clerkProxy(request, event) : continueRequest(request);
}

export const config = {
  matcher: ["/admin/:path*", "/sign-in/:path*"],
};
