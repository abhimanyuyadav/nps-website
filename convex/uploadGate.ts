import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery, mutation } from "./_generated/server";
import { requireRole } from "./lib/auth";
import { enforceRateLimit } from "./lib/rateLimit";
import { ALLOWED_MIME_TYPES } from "../lib/media-upload-policy";

const roles = ["admin", "publisher", "editor"] as const;
export const chunk = mutation({
  args: { data: v.bytes() },
  handler: async (ctx, { data }) => {
    const user = await requireRole(ctx, roles);
    if (!data.byteLength || data.byteLength > 900000) throw new ConvexError("Invalid upload part.");
    await enforceRateLimit(ctx, { key: user._id, scope: "upload:parts", limit: 300, windowMs: 600000 });
    const id = await ctx.db.insert("uploadChunks", { owner: user._id, data });
    await ctx.scheduler.runAfter(30 * 60000, internal.uploadGate.expire, { id });
    return id;
  },
});
export const expire = internalMutation({
  args: { id: v.id("uploadChunks") },
  handler: async (ctx, { id }) => {
    if (await ctx.db.get("uploadChunks", id)) await ctx.db.delete("uploadChunks", id);
  },
});
// Consume private pieces once. No raw upload URL or public storage object exists.
export const take = internalMutation({
  args: { ids: v.array(v.id("uploadChunks")) },
  handler: async (ctx, { ids }) => {
    const user = await requireRole(ctx, roles);
    if (ids.length > 4) throw new ConvexError("Too many parts.");
    const result: ArrayBuffer[] = [];
    for (const id of ids) {
      const part = await ctx.db.get("uploadChunks", id);
      if (!part || part.owner !== user._id) throw new ConvexError("Upload expired. Try again.");
      result.push(part.data);
      await ctx.db.delete("uploadChunks", id);
    }
    return result;
  },
});
export const record = internalMutation({
  args: { storageId: v.id("_storage"), mimeType: v.string(), inputSize: v.number() },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, roles);
    await ctx.db.insert("uploadChecks", { ...args, owner: user._id });
  },
});
// Only the deployment owner can attest a local scan via the management CLI.
export const attest = internalMutation({
  args: { digest: v.string(), mimeType: v.string() },
  handler: async (ctx, args) => {
    if (!/^[0-9a-f]{64}$/.test(args.digest) || !ALLOWED_MIME_TYPES.has(args.mimeType))
      throw new ConvexError("Invalid scan receipt.");
    const id = await ctx.db.insert("uploadScans", args);
    await ctx.scheduler.runAfter(86400000, internal.uploadGate.expireScan, { id });
  },
});
export const expireScan = internalMutation({
  args: { id: v.id("uploadScans") },
  handler: async (ctx, { id }) => {
    if (await ctx.db.get("uploadScans", id)) await ctx.db.delete("uploadScans", id);
  },
});
export const scanned = internalQuery({
  args: { digest: v.string(), mimeType: v.string() },
  handler: async (ctx, { digest, mimeType }) => {
    const scan = await ctx.db
      .query("uploadScans")
      .withIndex("by_digest", (q) => q.eq("digest", digest))
      .order("desc")
      .first();
    return !!scan && scan.mimeType === mimeType && Date.now() - scan._creationTime < 86400000;
  },
});
