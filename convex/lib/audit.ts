import { internal } from "../_generated/api";
import type { MutationCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";

export async function writeAudit(
  ctx: MutationCtx,
  actor: Pick<Doc<"users">, "_id" | "clerkUserId"> | null,
  entry: {
    action: string;
    entityType: string;
    entityId?: string;
    archiveReceipt?: string;
    summary: string;
    metadata?: Record<string, string>;
  },
): Promise<void> {
  const eventId = await ctx.db.insert("auditLogs", {
    actorId: actor?._id,
    actorClerkId: actor?.clerkUserId,
    ...entry,
    createdAt: Date.now(),
  });
  if (
    [
      "user.updated",
      "employee.assigned",
      "employee.archived",
      "employee.joined",
      "employee.invited",
      "employee.invitation_revoked",
    ].includes(entry.action)
  ) {
    const inbox = await ctx.db.query("securityAlertContact").unique();
    if (inbox?.verifiedAt)
      await ctx.scheduler.runAfter(0, internal.admin.sendAccessAlert, {
        id: inbox._id,
        version: inbox.verifiedAt,
        eventId,
        attempt: 0,
      });
  }
}
