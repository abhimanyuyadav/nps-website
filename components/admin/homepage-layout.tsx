"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

export function HomepageLayout() {
  const settings = useQuery(api.admin.getSiteSettings, {});
  const change = useMutation(api.admin.setHomepageLayout);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const classic = settings?.classicHomepage === true;
  const action = classic ? "Use quick links layout" : "Restore original layout";

  async function switchLayout() {
    if (!window.confirm(action + " for all visitors? Your photos, slides and notices will stay saved."))
      return;
    setSaving(true);
    setMessage("");
    try {
      await change({ classic: !classic });
      setMessage("Saved. The homepage may take a few minutes to refresh.");
    } catch {
      setMessage("Could not save the layout. Please refresh and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-label="Homepage layout"
      className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-extrabold text-[#12123a]">Homepage layout</h2>
          <p className="mt-1 text-sm text-slate-600">
            {settings === undefined
              ? "Loading layout…"
              : !settings
                ? "Save school settings first."
                : classic
                  ? "Original layout · Full-height slideshow"
                  : "Quick links layout · Short slideshow, four shortcuts and latest notices"}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            You can switch back anytime. Your photos and text stay saved.
          </p>
        </div>
        <button
          className="rounded-xl bg-[#2e3192] px-4 py-3 text-sm font-bold text-white hover:bg-[#262873] disabled:opacity-50"
          disabled={!settings || saving}
          type="button"
          onClick={switchLayout}
        >
          {saving ? "Saving…" : action}
        </button>
      </div>
      <p role="status" className="mt-2 text-sm font-semibold text-[#2e3192] empty:hidden">
        {message}
      </p>
    </section>
  );
}
