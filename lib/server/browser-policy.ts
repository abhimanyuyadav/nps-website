const isProduction = process.env.NODE_ENV === "production";
const clerkFapiOrigin = (() => {
  try {
    const value = process.env.NEXT_PUBLIC_CLERK_FAPI;
    if (!value) return "";
    const url = new URL(value);
    return url.protocol === "https:" ? ` ${url.origin}` : "";
  } catch {
    return "";
  }
})();

export function schoolContentSecurityPolicy(
  scriptMode: "application" | "public" | "none" | "staff-form" = "application",
  identityOrigin?: string,
  scriptNonce?: string,
) {
  const inlineScripts = scriptNonce ? `'nonce-${scriptNonce}'` : "'unsafe-inline'";
  return [
    "default-src 'self'",
    "base-uri 'self'",
    scriptMode === "staff-form" ? "form-action 'none'" : "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    scriptMode === "staff-form"
      ? [
          "script-src 'self'",
          identityOrigin,
          "https://*.protect.clerk.com",
          "https://challenges.cloudflare.com",
        ]
          .filter(Boolean)
          .join(" ")
      : scriptMode === "none"
        ? "script-src 'none'"
        : scriptMode === "public"
          ? "script-src 'self' https://challenges.cloudflare.com"
          : `script-src 'self' ${inlineScripts}${isProduction ? "" : " 'unsafe-eval'"} https://*.clerk.accounts.dev https://*.clerk.com https://*.protect.clerk.com https://challenges.cloudflare.com${clerkFapiOrigin}`,
    // Clerk UI can load on demand even on the native staff email form.
    ...(scriptMode === "public" || scriptMode === "none"
      ? ["style-src 'self'", "style-src-attr 'none'"]
      : ["style-src 'self' 'unsafe-inline'"]),
    "font-src 'self' data:",
    `img-src 'self' data: blob: https://*.convex.cloud https://img.clerk.com https://images.clerk.dev${clerkFapiOrigin}`,
    "media-src 'self' blob: https://*.convex.cloud",
    `connect-src 'self' https://*.convex.cloud wss://*.convex.cloud https://*.clerk.accounts.dev https://*.clerk.com https://*.protect.clerk.com https://clerk-telemetry.com https://*.clerk-telemetry.com https://img.clerk.com https://challenges.cloudflare.com${clerkFapiOrigin}`,
    `frame-src 'self' https://*.clerk.accounts.dev https://*.clerk.com https://*.protect.clerk.com https://challenges.cloudflare.com${clerkFapiOrigin}`,
    "worker-src 'self' blob:",
    ...(isProduction ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}
