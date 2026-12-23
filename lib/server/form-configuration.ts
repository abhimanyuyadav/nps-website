import "server-only";
import { isConfiguredSecret } from "@/lib/security/configuration";

/** Only checks this web deployment's configuration, not backend connectivity. */
export function getPublicFormConfiguration() {
  const fingerprintSecret = process.env.REQUEST_FINGERPRINT_SECRET;
  const formServiceSecret = process.env.FORM_SERVICE_SECRET;
  const convexUrl = process.env.NEXT_PUBLIC_WORKFLOW_CONVEX_URL || process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!isConfiguredSecret(fingerprintSecret) || !isConfiguredSecret(formServiceSecret) || !convexUrl)
    return null;
  return { fingerprintSecret, formServiceSecret, convexUrl };
}

/** The deployed school requires Turnstile. Local development may omit both keys. */
export function turnstileMode() {
  const site = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!site && !secret && process.env.VERCEL_ENV !== "production") return "disabled";
  if (!site?.trim() || !secret?.trim() || site !== site.trim() || secret !== secret.trim())
    return "incomplete";
  return "enabled";
}

// Article covers and student photos use the same signing keys but no form widget.
export function getSubmissionConfiguration() {
  return turnstileMode() === "incomplete" ? null : getPublicFormConfiguration();
}

export function hasPublicFormConfiguration() {
  return getSubmissionConfiguration() !== null;
}
