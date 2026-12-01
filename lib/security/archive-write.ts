import { z } from "zod";

const id = z.string().regex(/^[a-z0-9]{16,64}$/);
const campaignId = z.strictObject({ campaignId: id });
function command<S extends string, T extends z.ZodType>(source: S, params: T) {
  return z.strictObject({ operation: z.literal("write"), source: z.literal(source), params });
}

// Only commands used by the historical staff screens may reach the archive.
export const archiveWrite = z.discriminatedUnion("source", [
  command("admin:retryJob", z.strictObject({ jobId: id })),
  command("admin:closeAiConversation", z.strictObject({ conversationId: id })),
  command(
    "admin:updateSubmission",
    z.strictObject({
      type: z.enum(["admissions", "contacts", "eventRegistrations"]),
      id,
      status: z.string().min(1).max(64),
      assignedTo: id.optional(),
      internalNotes: z.string().max(5000).optional(),
    }),
  ),
  command(
    "admin:updateSubscriber",
    z.strictObject({ subscriberId: id, status: z.enum(["unsubscribed", "bounced"]) }),
  ),
  command("admin:cancelNewsletterCampaign", campaignId),
  command("admin:scheduleNewsletterCampaign", campaignId.extend({ scheduledAt: z.number().optional() })),
  command(
    "admin:upsertNewsletterCampaign",
    z.strictObject({
      campaignId: id.optional(),
      campaign: z.strictObject({
        title: z.string().max(180),
        subject: z.string().max(180),
        preheader: z.string().max(300).optional(),
        body: z.string().max(50000),
      }),
    }),
  ),
  command("assistantAdmin:setEnabled", z.strictObject({ enabled: z.boolean() })),
  command("assistantAdmin:removeContext", z.strictObject({ id })),
  command(
    "assistantAdmin:upsertContext",
    z.strictObject({
      id: id.optional(),
      context: z.strictObject({
        title: z.string().max(160),
        category: z.string().max(80),
        content: z.string().max(12000),
        keywords: z.array(z.string().max(60)).max(20),
        publicPath: z.string().optional(),
        priority: z.number(),
        status: z.enum(["draft", "published", "archived"]),
      }),
    }),
  ),
]);
