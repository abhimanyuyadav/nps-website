"use node";

import { createHash } from "node:crypto";
import sharp from "sharp";
import { ConvexError, v } from "convex/values";
import { action, internalAction } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { MAX_FILE_SIZE } from "../lib/media-upload-policy";
import { checkName } from "../lib/upload-name";

const invalid = () => new ConvexError("The file is damaged, unsafe, or has the wrong label.");
export async function inspect(
  data: Buffer,
  name: string,
  mime: string,
  scanned: (digest: string) => Promise<boolean>,
) {
  checkName(name, mime);
  if (!data.length || data.length > MAX_FILE_SIZE || data.includes("EICAR-STANDARD-ANTIVIRUS-TEST-FILE"))
    throw invalid();
  if (!mime.startsWith("image/")) {
    if (!(await scanned(createHash("sha256").update(data).digest("hex"))))
      throw new ConvexError(
        "Ask the school administrator to scan this document or video, then upload the same file within 24 hours.",
      );
    return data;
  }
  // Do not pass arbitrary formats (especially SVG/XML) to native decoders.
  const start = data.subarray(0, 16).toString("hex");
  const tail = data.subarray(-12).toString("hex");
  const envelopes: Record<string, boolean> = {
    jpeg: start.startsWith("ffd8ff") && tail.endsWith("ffd9"),
    png: start.startsWith("89504e470d0a1a0a") && tail === "0000000049454e44ae426082",
    webp:
      data.length >= 12 &&
      start.startsWith("52494646") &&
      start.slice(16, 24) === "57454250" &&
      data.readUInt32LE(4) + 8 === data.length,
    gif: /^474946383[79]61/.test(start) && tail.endsWith("3b"),
    avif: start.slice(8, 16) === "66747970" && data.subarray(8, 64).includes("avif"),
  };
  const format = mime.slice(6) as "jpeg" | "png" | "gif" | "webp" | "avif";
  if (!envelopes[format]) throw invalid();
  try {
    const image = sharp(data, { animated: true, failOn: "warning", limitInputPixels: 32000000 });
    const meta = await image.metadata();
    if (
      meta.format !== format &&
      !(format === "avif" && meta.format === "heif" && meta.compression === "av1")
    )
      throw invalid();
    // Rebuild from decoded pixels. Never carry raw input, EXIF or embedded payloads into storage.
    const output = await image
      .autoOrient()
      .toFormat(format, { quality: 90 })
      .timeout({ seconds: 30 })
      .toBuffer();
    if (!output.length || output.length > MAX_FILE_SIZE) throw invalid();
    return output;
  } catch {
    throw invalid();
  }
}

export const stage = action({
  args: { ids: v.array(v.id("uploadChunks")), fileName: v.string(), mimeType: v.string(), size: v.number() },
  returns: v.id("_storage"),
  handler: async (ctx, { ids, fileName, mimeType, size }): Promise<Id<"_storage">> => {
    checkName(fileName, mimeType);
    if (
      !Number.isSafeInteger(size) ||
      size < 1 ||
      size > MAX_FILE_SIZE ||
      !ids.length ||
      ids.length > 60 ||
      new Set(ids).size !== ids.length
    )
      throw invalid();
    const parts: Buffer[] = [];
    let total = 0;
    for (let i = 0; i < ids.length; i += 4) {
      const batch: ArrayBuffer[] = await ctx.runMutation(internal.uploadGate.take, {
        ids: ids.slice(i, i + 4),
      });
      for (const data of batch) {
        total += data.byteLength;
        if (total > size) throw invalid();
        parts.push(Buffer.from(data));
      }
    }
    if (total !== size) throw invalid();
    const output = await inspect(Buffer.concat(parts), fileName, mimeType, (digest) =>
      ctx.runQuery(internal.uploadGate.scanned, { digest, mimeType }),
    );
    const storageId = await ctx.storage.store(new Blob([new Uint8Array(output)], { type: mimeType }));
    await ctx.runMutation(internal.uploadGate.record, { storageId, inputSize: size, mimeType });
    return storageId;
  },
});

// Owner-only, memory-only acceptance check of the deployed decoder. No school files or identities.
export const selfTest = internalAction({
  args: {},
  handler: async () => {
    const results: Record<string, boolean> = {};
    const no = async () => false;
    const sample = () => sharp({ create: { width: 8, height: 8, channels: 3, background: "#334455" } });
    for (const fmt of ["jpeg", "png", "webp", "avif", "gif"] as const) {
      const bytes = await sample().toFormat(fmt).toBuffer();
      results[fmt] = (await inspect(bytes, "sample." + fmt, "image/" + fmt, no)).length > 0;
    }
    const png = await sample().png().toBuffer();
    const cases: [string, Buffer, string, string][] = [
      ["mismatchedType", png, "a.jpg", "image/jpeg"],
      ["wrongName", png, "a.jpg", "image/png"],
      ["trailer", Buffer.concat([png, Buffer.from("extra")]), "a.png", "image/png"],
      ["truncated", png.subarray(0, 20), "a.png", "image/png"],
      ["markup", Buffer.from("<html>sample</html>"), "a.png", "image/png"],
      ["unscannedDocument", Buffer.from("%PDF-1.7"), "a.pdf", "application/pdf"],
      ["unscannedVideo", Buffer.from("sample"), "a.mp4", "video/mp4"],
    ];
    for (const [key, bytes, name, mime] of cases) {
      try {
        await inspect(bytes, name, mime, no);
        results[key] = false;
      } catch (error) {
        if (!(error instanceof ConvexError)) throw error;
        results[key] = true;
      }
    }
    return results;
  },
});
