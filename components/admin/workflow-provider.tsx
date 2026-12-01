"use client";
import { useAuth } from "@clerk/nextjs";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { ConvexProviderWithAuth, ConvexReactClient, useConvexAuth, useMutation } from "convex/react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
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

function WorkflowSession({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const sync = useMutation(api.users.syncCurrent);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    sync({}).then(
      () => {
        if (active) setState("ready");
      },
      () => {
        if (active) setState("error");
      },
    );
    return () => {
      active = false;
    };
  }, [sync, isAuthenticated]);
  if (isLoading) return <p>Checking staff accessâ€¦</p>;
  if (!isAuthenticated || state === "error")
    return <p>Could not open the new records with this staff account. Refresh to try again.</p>;
  return state === "ready" ? children : <p>Opening new recordsâ€¦</p>;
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
