// @vitest-environment node
import sharp from "sharp";
import { convexTest } from "convex-test";
import { expect, it } from "vitest";
import { createHash } from "node:crypto";
import schema from "./schema";
import { modules } from "./test.setup";
import { api, internal } from "./_generated/api";

it("checks real images and rejects malformed and unapproved inputs", async () => {
  const t = convexTest(schema, modules);
  const results = await t.action(internal.uploadInspect.selfTest, {});
  expect(Object.values(results)).toEqual(Array(12).fill(true));
});
it("binds private pieces and checked files to the uploader and rejects the old upload path", async () => {
  const t = convexTest(schema, modules);
  for (const id of ["alice", "bob"])
    await t.run((ctx) =>
      ctx.db.insert("users", {
        clerkUserId: id,
        email: id + "@example.test",
        name: id,
        roles: ["admin"],
        status: "active",
        createdAt: 1,
        updatedAt: 1,
      }),
    );
  const a = t.withIdentity({ subject: "alice" }),
    b = t.withIdentity({ subject: "bob" });
  const img = await sharp({ create: { width: 8, height: 8, channels: 3, background: "red" } })
    .png()
    .toBuffer();
  const data = new Uint8Array(img).buffer;
  await expect(t.mutation(api.uploadGate.chunk, { data })).rejects.toThrow();
  await expect(a.mutation(api.media.generateUploadUrl, {})).rejects.toThrow();
  const ids = [await a.mutation(api.uploadGate.chunk, { data })];
  const meta = { size: img.length, fileName: "photo.png", mimeType: "image/png" };
  await expect(b.action(api.uploadInspect.stage, { ids, ...meta })).rejects.toThrow();
  const storageId = await a.action(api.uploadInspect.stage, { ids, ...meta });
  await expect(b.mutation(api.media.finalizeUpload, { storageId, ...meta })).rejects.toThrow();
  const media = await a.mutation(api.media.finalizeUpload, { storageId, ...meta });
  expect(await a.mutation(api.media.finalizeUpload, { storageId, ...meta })).toBe(media);
});
it("rejects modified or relabeled files after a clean scan", async () => {
  const t = convexTest(schema, modules);
  const receipt = {
    digest: createHash("sha256").update("fixture").digest("hex"),
    mimeType: "application/pdf",
  };
  await t.mutation(internal.uploadGate.attest, receipt);
  expect(await t.query(internal.uploadGate.scanned, receipt)).toBe(true);
  expect(await t.query(internal.uploadGate.scanned, { ...receipt, mimeType: "video/mp4" })).toBe(false);
  expect(await t.query(internal.uploadGate.scanned, { ...receipt, digest: "a".repeat(64) })).toBe(false);
});
