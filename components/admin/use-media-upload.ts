import { useRef } from "react";
import { useAuth } from "@clerk/nextjs";
import { ALLOWED_MIME_TYPES, MAX_FILE_SIZE } from "@/lib/media-upload-policy";
import { receipt, uploadKey } from "./upload-receipts";
import { useConvex, useMutation } from "convex/react";
import { mediaApi } from "./convex-api";

export function useMediaUpload() {
  const generateUploadUrl = useMutation(mediaApi.generateUploadUrl);
  const finalizeUpload = useMutation(mediaApi.finalizeUpload);
  const { userId, sessionId } = useAuth();
  const scope = JSON.stringify([useConvex().url, userId, sessionId]);
  const pending = useRef(new WeakMap<File, { scope: string; id: string }>());
  return async (file: File, alt: string, targetFolder: string) => {
    if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) throw new Error("This file type is not supported.");
    if (!file.size || file.size > MAX_FILE_SIZE) throw new Error("Choose a nonempty file of 50 MB or less.");
    const key = userId && sessionId ? await uploadKey(file, scope).catch(() => undefined) : undefined;
    const previous = pending.current.get(file);
    let storageId = previous?.scope === scope ? previous.id : receipt(key);
    if (!storageId) {
      const uploadUrl = await generateUploadUrl({});
      const response = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!response.ok) throw new Error("Storage upload failed (" + response.status + ").");
      const payload = (await response.json()) as { storageId?: string };
      if (!payload.storageId) throw new Error("Storage did not return a file identifier.");
      storageId = payload.storageId;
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
