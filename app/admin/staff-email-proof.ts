"use server";

import { createHmac } from "node:crypto";
import { currentUser } from "@clerk/nextjs/server";
import { isConfiguredSecret } from "@/lib/security/configuration";
import { staffEmailPayload } from "@/lib/security/staff-email-proof";

// Some Clerk session tokens omit the address. Only attest the signed-in user's
// verified primary address returned by Clerk, never a browser-supplied value.
export async function verifiedStaffEmail() {
  const key = process.env.FORM_SERVICE_SECRET;
  if (!isConfiguredSecret(key)) throw new Error("Staff verification is unavailable.");
  const user = await currentUser();
  const primary = user?.primaryEmailAddress;
  if (!user || primary?.verification?.status !== "verified")
    throw new Error("Verify your school sign-in email first.");
  const email = primary.emailAddress;
  const issuedAt = Date.now();
  const signature = createHmac("sha256", key)
    .update(staffEmailPayload(user.id, email, issuedAt))
    .digest("hex");
  return { email, issuedAt, signature };
}
