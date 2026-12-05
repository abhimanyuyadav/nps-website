"use client";
import { useAuth } from "@clerk/nextjs";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { ConvexProviderWithAuth, ConvexReactClient, useConvexAuth, useQuery } from "convex/react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useCallback, type ReactNode } from "react";
import { HistoricalWorkflow } from "./use-workflow-mutation";
import { api } from "@/convex/_generated/api";

const url = process.env.NEXT_PUBLIC_WORKFLOW_CONVEX_URL;
const client = url ? new ConvexReactClient(url) : null;

const archiveUrl = process.env.NEXT_PUBLIC_ARCHIVE_CONVEX_URL;
const archiveClient = archiveUrl ? new ConvexReactClient(archiveUrl) : null;

function useWorkflowAuth() {
  const { isLoaded, isSignedIn, userId, sessionId } = useAuth();
  const fetchAccessToken = useCallback(async () => {
    if (!userId || !sessionId) return null;
    const response = await fetch("/admin/workflow-token", { method: "POST", cache: "no-store" });
    return response.ok ? ((await response.json()).token as string) : null;
  }, [userId, sessionId]);
  return { isLoading: !isLoaded, isAuthenticated: Boolean(isSignedIn), fetchAccessToken };
}

export function WorkflowSession({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const { isAuthenticated, isLoading } = useConvexAuth();
  // workflow-token already checks both rosters and provisions missing delegated
  // profiles. Observe current access without rewriting a profile on each visit.
  const staff = useQuery(api.users.current, isAuthenticated && userId ? {} : "skip");
  if (isLoading) return <p>Checking staff access…</p>;
  if (isAuthenticated && userId && staff === undefined) return <p>Opening new records…</p>;
  if (!isAuthenticated || !userId || staff?.clerkUserId !== userId || staff.status !== "active" || !staff.roles.length)
    return <p>Could not open the new records with this staff account. Refresh to try again.</p>;
  return children;
}

export function WorkflowProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const historyAvailable = pathname !== "/admin/forms";
  const archive = useSearchParams().get("archive") === "1" && historyAvailable;
  if (!client && !archive) return children;
  const detail = pathname.startsWith("/admin/admissions/");
  const archiveView = archiveClient ? (
    <ConvexProviderWithClerk client={archiveClient} useAuth={useAuth}>
      <HistoricalWorkflow.Provider value={true}>{children}</HistoricalWorkflow.Provider>
    </ConvexProviderWithClerk>
  ) : (
    <p>Earlier school records are unavailable.</p>
  );
  return (
    <>
      {!detail && historyAvailable && (
        <nav aria-label="Record history" className="mb-5 flex gap-4 text-sm font-semibold">
          <Link
            aria-current={!archive ? "page" : undefined}
            className={!archive ? "underline" : ""}
            href={pathname}
          >
            New records
          </Link>
          <Link
            aria-current={archive ? "page" : undefined}
            className={archive ? "underline" : ""}
            href={pathname + "?archive=1"}
          >
            Earlier records
          </Link>
        </nav>
      )}
      {archive ? (
        archiveView
      ) : client ? (
        <ConvexProviderWithAuth client={client} useAuth={useWorkflowAuth}>
          <WorkflowSession>{children}</WorkflowSession>
        </ConvexProviderWithAuth>
      ) : (
        children
      )}
    </>
  );
}
