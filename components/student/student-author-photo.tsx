"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
const endpoint = "/api/student/profile/photo";
export function AuthorPhoto() {
  const [photo, setPhoto] = useState<string | null>(null),
    [busy, setBusy] = useState(true),
    [message, setMessage] = useState("");
  useEffect(() => {
    const c = new AbortController();
    fetch(endpoint, { cache: "no-store", signal: c.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        setPhoto(data.photo);
        if (data.status === "pending") setMessage("Your new photo is waiting for school approval.");
        if (data.status === "rejected") setMessage("The school declined your photo. Please choose another one.");
      })
      .catch(() => {
        if (!c.signal.aborted) setMessage("Your photo could not be loaded.");
      })
      .finally(() => {
        if (!c.signal.aborted) setBusy(false);
      });
    return () => c.abort();
  }, []);
  async function save(file?: File) {
    if (busy) return;
    if (file && file.size > 4000000) {
      setMessage("Choose a photo under 4 MB.");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch(endpoint, {
        method: file ? "POST" : "DELETE",
        body: file,
        headers: file ? { "Content-Type": file.type } : undefined,
      });
      if (!r.ok) {
        setMessage(
          r.status === 400
            ? "Choose a JPG, PNG or WebP photo under 4 MB."
            : "Your photo could not be saved. Please try again.",
        );
        return;
      }
      const data = await r.json();
      setPhoto(data.photo);
      setMessage(file ? "Your new photo is waiting for school approval." : "Your author photo was removed.");
    } catch {
      setMessage("Your photo could not be saved. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
      <h2 className="text-xl font-extrabold">Author photo</h2>
      <p className="my-2 text-sm text-slate-600">
        Optional. The school checks your photo before it appears on your published articles. Your previous photo stays public until the new one is approved. You can remove both at any time.
      </p>
      {photo && (
        <Image
          unoptimized
          className="my-3 rounded-full"
          alt="Your author photo"
          width={56}
          height={56}
          src={"data:image/webp;base64," + photo}
        />
      )}
      <label className="block text-sm font-bold">
        Choose a photo
        <input
          className="mt-1 block max-w-full text-sm"
          type="file"
          disabled={busy}
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) void save(file);
          }}
        />
      </label>
      {photo && (
        <button
          type="button"
          className="mt-3 text-sm font-bold underline"
          disabled={busy}
          onClick={() => void save()}
        >
          Remove photo
        </button>
      )}
      <p aria-live="polite" className="text-sm">
        {message}
      </p>
    </section>
  );
}
