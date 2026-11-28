const storageKey = "nps.pending-uploads.v1";
const lifetime = 24 * 60 * 60 * 1000;
type Receipt = { key: string; id: string; expires: number };

export async function uploadKey(file: File, scope: string) {
  // A digest binds a receipt to these exact bytes, MIME type, deployment and staff session.
  if (!globalThis.crypto?.subtle || !file.arrayBuffer) return undefined;
  const digest = async (bytes: BufferSource) => {
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
  };
  return digest(
    new TextEncoder().encode(JSON.stringify([scope, file.type, await digest(await file.arrayBuffer())])),
  );
}

export function receipt(key: string | undefined, update?: { id?: string }) {
  if (!key) return undefined;
  try {
    const now = Date.now();
    const saved: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? "[]");
    const rows: Receipt[] = Array.isArray(saved)
      ? saved.filter(
          (row) => row && typeof row.id === "string" && typeof row.key === "string" && row.expires > now,
        )
      : [];
    if (!update) return rows.find((row) => row.key === key)?.id;
    const keep = rows.filter((row) => row.key !== key).slice(-19);
    if (update.id) keep.push({ key, id: update.id, expires: now + lifetime });
    if (keep.length) sessionStorage.setItem(storageKey, JSON.stringify(keep));
    else sessionStorage.removeItem(storageKey);
  } catch {
    // Blocked or full browser storage does not prevent the normal upload.
  }
  return undefined;
}
