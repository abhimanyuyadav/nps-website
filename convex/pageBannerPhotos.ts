import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireRole } from "./lib/auth";
import { writeAudit } from "./lib/audit";
import { isPagePhotoPath } from "../lib/content/page-photos";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

async function photoUrl(ctx: QueryCtx, storageId: Id<"_storage">) {
  const media = await ctx.db
    .query("mediaAssets")
    .withIndex("by_storage_id", (q) => q.eq("storageId", storageId))
    .unique();
  if (media?.status !== "ready" || !media.mimeType.startsWith("image/")) return null;
  return ctx.storage.getUrl(storageId);
}
export const getPublished = query({
  args: { path: v.string() },
  handler: async (ctx, { path }) => {
    if (!isPagePhotoPath(path)) return null;
    const row = await ctx.db
      .query("pageBannerPhotos")
      .withIndex("by_path", (q) => q.eq("path", path))
      .unique();
    return row ? photoUrl(ctx, row.storageId) : null;
  },
});
export const current = query({
  args: { path: v.string() },
  handler: async (ctx, { path }) => {
    await requireRole(ctx, ["admin", "publisher"]);
    const row = await ctx.db
      .query("pageBannerPhotos")
      .withIndex("by_path", (q) => q.eq("path", path))
      .unique();
    return row ? { storageId: row.storageId, url: await photoUrl(ctx, row.storageId) } : null;
  },
});
export const publish = mutation({
  args: { path: v.string(), storageId: v.union(v.id("_storage"), v.null()) },
  handler: async (ctx, { path, storageId }) => {
    const actor = await requireRole(ctx, ["admin", "publisher"]);
    if (!isPagePhotoPath(path)) throw new ConvexError("Choose a page from the list.");
    const row = await ctx.db
      .query("pageBannerPhotos")
      .withIndex("by_path", (q) => q.eq("path", path))
      .unique();
    if (storageId) {
      if (!(await photoUrl(ctx, storageId)))
        throw new ConvexError("Choose an available image from the school media library.");
      if (row) await ctx.db.patch("pageBannerPhotos", row._id, { storageId });
      else await ctx.db.insert("pageBannerPhotos", { path, storageId });
    } else if (row) await ctx.db.delete("pageBannerPhotos", row._id);
    else return;
    await writeAudit(ctx, actor, {
      action: storageId ? "page.banner_published" : "page.banner_removed",
      entityType: "pageBannerPhotos",
      entityId: path,
      summary: "Updated the page background photo.",
    });
  },
});
