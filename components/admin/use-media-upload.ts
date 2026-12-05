import { api } from "@/convex/_generated/api";
import { checkName } from "@/lib/upload-name";
import { useRef } from "react";
import { useAuth } from "@clerk/nextjs";
import { ALLOWED_MIME_TYPES, MAX_FILE_SIZE } from "@/lib/media-upload-policy";
import { receipt, uploadKey } from "./upload-receipts";
import { useConvex, useMutation } from "convex/react";
import { mediaApi } from "./convex-api";

export function useMediaUpload() {
  const client = useConvex();
  const finalizeUpload = useMutation(mediaApi.finalizeUpload);
  const { userId, sessionId } = useAuth();
  const scope = JSON.stringify([client.url, userId, sessionId]);
  const pending = useRef(new WeakMap<File, { scope: string; id: string }>());
  return async (file: File, alt: string, targetFolder: string) => {
    if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) throw new Error("This file type is not supported.");
    if (!file.size || file.size > MAX_FILE_SIZE) throw new Error("Choose a nonempty file of 50 MB or less.");
    checkName(file.name, file.type);
    const key = userId && sessionId ? await uploadKey(file, scope).catch(() => undefined) : undefined;
    const previous = pending.current.get(file);
    let storageId = previous?.scope === scope ? previous.id : receipt(key);
    if (!storageId) {
      const ids = [];
      for (let start = 0; start < file.size; start += 900000) {
        const data = await file.slice(start, start + 900000).arrayBuffer();
        ids.push(await client.mutation(api.uploadGate.chunk, { data }));
      }
      storageId = await client
        .action(api.uploadInspect.stage, {
          ids,
          fileName: file.name,
          mimeType: file.type,
          size: file.size,
        })
        .catch(() => {
          throw new Error(
            file.type.startsWith("image/")
              ? "Photo blocked. Check that the file opens and its name matches its format. Try the original photo."
              : "File blocked. Check the file type and ask the school administrator to scan this exact file. Then retry within 24 hours.",
          );
        });
      pending.current.set(file, { scope, id: storageId });
      receipt(key, { id: storageId });
    }
    try {
      await finalizeUpload({
        storageId,
        fileName: file.name,
        mimeType: file.type,
        size: file.size,
        ...(alt.trim() ? { alt: alt.trim() } : {}),
        ...(targetFolder.trim() ? { folder: targetFolder.trim() } : {}),
      });
    } catch (error) {
      if ((error as { data?: { code?: string } } | null)?.data?.code === "UPLOAD_MISSING") {
        receipt(key, {});
        pending.current.delete(file);
      }
      throw error;
    }
    receipt(key, {});
    pending.current.delete(file);
    return storageId;
  };
}
