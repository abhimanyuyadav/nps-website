import { ConvexError, type Infer, v } from "convex/values";
import type { UserIdentity } from "convex/server";
import { staffEmailPayload } from "../../lib/security/staff-email-proof";
import { delegatedStaffRoles } from "./auth";
import { isConfiguredSecret } from "./secrets";
import { normalizedEmail } from "./input";

const proof = v.object({ email: v.string(), issuedAt: v.number(), signature: v.string() });
export const emailProof = v.optional(proof);

export async function verifyStaffEmail(identity: UserIdentity, value: Infer<typeof proof>) {
  const secret = process.env.FORM_SERVICE_SECRET;
  const invalid = new ConvexError("Could not verify your school email. Please try again.");
  if (!isConfiguredSecret(secret) || delegatedStaffRoles(identity) !== null ||
      !Number.isSafeInteger(value.issuedAt) || Math.abs(Date.now() - value.issuedAt) > 60_000 ||
      !/^[a-f0-9]{64}$/.test(value.signature)) throw invalid;
  const email = normalizedEmail(value.email);
  if (identity.email && normalizedEmail(identity.email) !== email) throw invalid;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const signature = Uint8Array.from(value.signature.match(/../g)!, hex => parseInt(hex, 16));
  const payload = staffEmailPayload(identity.subject, value.email, value.issuedAt);
  if (!await crypto.subtle.verify("HMAC", key, signature, encoder.encode(payload))) throw invalid;
  return email;
}
