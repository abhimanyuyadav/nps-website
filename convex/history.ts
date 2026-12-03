import { ConvexError, v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { historyContent } from "./lib/historyFields";
import { requireRole } from "./lib/auth";
import { writeAudit } from "./lib/audit";
import {
  campusPhoto,
  gatePhoto,
  historyGroups,
  historyPhotos,
  initialHistory,
} from "../lib/content/school-history";
import { plainText } from "./lib/input";

export const published = query({
  args: {},
  handler: async (ctx) => {
    const row = await ctx.db.query("schoolHistory").unique();
    return row
      ? { content: row.content, images: row.images, revision: row.revision }
      : { content: initialHistory, images: [], revision: 0 };
  },
});
export const publish = mutation({
  args: { content: historyContent, revision: v.number() },
  handler: async (ctx, { content, revision }) => {
    const actor = await requireRole(ctx, ["admin", "publisher"]);
    const row = await ctx.db.query("schoolHistory").unique();
    if (revision !== (row?.revision ?? 0))
      throw new ConvexError("Another staff member saved changes. Reload the page before publishing.");
    content.title = plainText(content.title, "Page title", 1, 120);
    content.introduction = plainText(content.introduction, "Introduction", 0, 450);
    content.story = plainText(content.story, "School story", 1, 7000);
    for (const group of historyGroups) {
      if (content[group].length > 30) throw new ConvexError("Use up to 30 entries per section.");
      for (const item of content[group]) {
        item.label = plainText(item.label, "Entry label", 1, 160);
        item.detail = plainText(item.detail, "Entry description", 0, 800);
        if (group === "gallery" && !item.photo)
          throw new ConvexError("Choose a photo for each gallery entry.");
      }
    }
    const images = [];
    for (const ref of new Set(historyPhotos(content))) {
      if (ref === campusPhoto || ref === gatePhoto) continue;
      const id = ctx.db.system.normalizeId("_storage", ref);
      const asset =
        id &&
        (await ctx.db
          .query("mediaAssets")
          .withIndex("by_storage_id", (q) => q.eq("storageId", id))
          .unique());
      if (
        !asset ||
        asset.status !== "ready" ||
        !["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"].includes(asset.mimeType)
      )
        throw new ConvexError("Choose a school photo from the media library.");
      const url = await ctx.storage.getUrl(asset.storageId);
      if (!url) throw new ConvexError("A selected photo is unavailable. Choose it again.");
      images.push({ id: asset.storageId, url });
    }
    const values = { content, images, revision: revision + 1 };
    const id = row ? row._id : await ctx.db.insert("schoolHistory", values);
    if (row) await ctx.db.patch("schoolHistory", id, values);
    await writeAudit(ctx, actor, {
      action: "history.published",
      entityType: "schoolHistory",
      entityId: id,
      summary: "Published the school History page.",
    });
    return values.revision;
  },
});
