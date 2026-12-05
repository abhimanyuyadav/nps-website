import { ConvexError } from "convex/values";

const types: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  pdf: "application/pdf",
  doc: "application/msword",
  xls: "application/vnd.ms-excel",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
};
export function checkName(name: string, mime: string) {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase();
  if (
    !ext ||
    name.length > 240 ||
    /[\\/:<>|\p{Cc}\p{Cf}]/u.test(name) ||
    /\.(exe|com|bat|cmd|msi|js|vbs|sh|html?|svg|ps1|scr|lnk|jar|php)\./i.test(name) ||
    !Object.hasOwn(types, ext) ||
    types[ext] !== mime
  )
    throw new ConvexError("The file name and type must match. Choose the original file.");
}
