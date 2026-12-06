"use client";

import { useAuth } from "@clerk/nextjs";
import { useMutation } from "convex/react";
import { useEffect, useRef } from "react";
import { clerkConfigured, convexConfigured } from "./admin-gate";
import { api } from "@/convex/_generated/api";
import { verifiedStaffEmail } from "@/app/admin/staff-email-proof";
import { ConvexError } from "convex/values";

export function AdminSessionSync() {
  if (!clerkConfigured || !convexConfigured) return null;
  return <Sync />;
}

function Sync() {
  const { isLoaded, isSignedIn } = useAuth();
  const syncCurrent = useMutation(api.users.syncCurrent);
  const attempted = useRef(false);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || attempted.current) return;
    attempted.current = true;
    void syncCurrent({}).catch(async error => {
      if (!(error instanceof ConvexError) || error.data?.code !== "EMAIL_REQUIRED") throw error;
      await syncCurrent({ emailProof: await verifiedStaffEmail() });
    }).catch(() => {
      window.dispatchEvent(
        new CustomEvent("nps:admin-sync-error", {
          detail:
            "We could not prepare your staff profile. Refresh the page, and contact the school administrator if the problem continues.",
        }),
      );
    });
  }, [isLoaded, isSignedIn, syncCurrent]);

  return null;
}
