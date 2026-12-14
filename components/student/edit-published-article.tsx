"use client";

import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { studentArticlesApi } from "./convex-api";

export function EditPublishedArticle({ articleId }: { articleId: string }) {
  const start = useMutation(studentArticlesApi.startRevision);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function open() {
    setBusy(true);
    setError(false);
    try {
      const id = await start({ articleId });
      router.push("/student/articles/" + encodeURIComponent(id) + "/edit");
    } catch {
      setError(true);
      setBusy(false);
    }
  }
  return (
    <div>
      <button type="button" disabled={busy} onClick={open}
        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-sky-50">
        {busy ? "Opening…" : "Edit published article"}
      </button>
      {error && <p role="alert" className="max-w-56 text-sm text-red-700">Could not open your draft. Refresh your articles and check your draft limit.</p>}
    </div>
  );
}
