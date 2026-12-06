"use client";
import { useState } from "react";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { NoticeBar } from "@/components/home/notice-bar";

type Settings = FunctionReturnType<typeof api.content.noticeBarSettings>;
type Draft = FunctionArgs<typeof api.content.saveNoticeBar>;
const button =
  "rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-40";
const field = "mt-1 block w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm";

export function NoticeBarEditor({
  openInitially,
  createNotice,
}: {
  openInitially: boolean;
  createNotice: () => void;
}) {
  const [open, setOpen] = useState(openInitially);
  const config = useQuery(api.content.noticeBarSettings, {});
  return (
    <section className="mb-5 min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 text-left font-bold"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Homepage notice bar{" "}
        <span className="text-sm">
          {config ? (config.enabled ? "On" : "Off") : "Loading…"} · {open ? "Close" : "Edit"}
        </span>
      </button>
      {config && (
        <div hidden={!open}>
          <BarForm config={config} open={open} createNotice={createNotice} />
        </div>
      )}
    </section>
  );
}
function BarForm({
  config,
  open,
  createNotice,
}: {
  config: Settings;
  open: boolean;
  createNotice: () => void;
}) {
  const choices = usePaginatedQuery(api.content.noticeBarChoices, open ? {} : "skip", {
    initialNumItems: 40,
  });
  const save = useMutation(api.content.saveNoticeBar);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState("Phone");
  const { entries, enabled, revision } = draft ?? config;
  const available = new Map([...config.selected, ...choices.results].map((row) => [row.id, row]));
  function change(next: Partial<Draft>) {
    setDraft({ enabled, entries, revision, ...next });
    setMessage("");
  }
  function move(i: number, offset: number) {
    const rows = [...entries];
    rows.splice(i + offset, 0, ...rows.splice(i, 1));
    change({ entries: rows });
  }
  const visible = entries.flatMap((e) => {
    const row = available.get(e.id);
    return row ? [{ slug: row.slug, title: row.title, headline: e.headline.trim() }] : [];
  });
  async function submit() {
    if (!draft) return;
    setBusy(true);
    try {
      await save(draft);
      setDraft(null);
      setMessage("Saved. The homepage may take a few minutes to refresh.");
    } catch (e) {
      setMessage(
        e instanceof ConvexError && typeof e.data === "string" ? e.data : "Could not save. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset disabled={busy} className="mt-4 min-w-0 space-y-4 border-t border-slate-100 pt-4">
      <label className="flex items-center gap-2 font-semibold">
        <input type="checkbox" checked={enabled} onChange={(e) => change({ enabled: e.target.checked })} />
        Show on homepage
      </label>
      <p className="text-sm text-slate-600">
        Turning this off keeps your list. Only published notices appear. One stays still. Two or more scroll.
      </p>
      <label className="block text-sm font-semibold">
        Add a notice
        <select
          className={field}
          disabled={entries.length >= 20}
          value=""
          onChange={(e) => {
            const choice = choices.results.find((row) => row.id === e.target.value);
            if (choice) change({ entries: [...entries, { id: choice.id, headline: "" }] });
          }}
        >
          <option value="">
            {entries.length >= 20
              ? "20 notices selected"
              : choices.status === "LoadingFirstPage"
                ? "Loading notices…"
                : "Choose a published notice"}
          </option>
          {choices.results
            .filter((row) => !entries.some((entry) => row.id === entry.id))
            .map((row) => (
              <option key={row.id} value={row.id}>
                {row.title}
              </option>
            ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        {choices.status === "CanLoadMore" && (
          <button className={button} onClick={() => choices.loadMore(40)}>
            Load more notices
          </button>
        )}
        <button className={button} onClick={createNotice}>
          Create a notice
        </button>
      </div>
      {entries.map((item, i) => (
        <div key={item.id} className="space-y-2 rounded-xl bg-slate-50 p-3 text-sm">
          <p className="font-bold break-words">
            {i + 1}. {available.get(item.id)?.title ?? "Notice unavailable"}
          </p>
          <label className="block">
            Short headline (optional)
            <input
              className={field}
              maxLength={100}
              placeholder="Use the notice title"
              value={item.headline}
              onChange={(e) =>
                change({
                  entries: entries.map((row, j) => (i === j ? { ...row, headline: e.target.value } : row)),
                })
              }
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className={button} disabled={i === 0} onClick={() => move(i, -1)}>
              Move up
            </button>
            <button className={button} disabled={i === entries.length - 1} onClick={() => move(i, 1)}>
              Move down
            </button>
            <button className={button} onClick={() => change({ entries: entries.filter((_, j) => i !== j) })}>
              Remove from bar
            </button>
          </div>
        </div>
      ))}
      {open && visible.length > 0 ? (
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold">
            Preview{" "}
            {["Phone", "Desktop"].map((size) => (
              <button
                aria-pressed={size === preview}
                key={size}
                className={button + " aria-pressed:bg-indigo-100"}
                onClick={() => setPreview(size)}
              >
                {size}
              </button>
            ))}
          </div>
          <div className="max-w-full overflow-x-auto rounded-lg border border-slate-200">
            <div className={preview === "Phone" ? "w-[360px] max-w-full" : "min-w-[1024px]"}>
              <NoticeBar preview notices={visible} />
            </div>
          </div>
        </div>
      ) : (
        <p className="text-sm">No notices to show. The bar stays hidden.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          disabled={!draft}
          onClick={submit}
          className="rounded-xl bg-[#2e3192] px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
        >
          {busy ? "Saving…" : "Save changes"}
        </button>
        {draft && (
          <button
            className={button}
            onClick={() => {
              setDraft(null);
              setMessage("");
            }}
          >
            Discard changes
          </button>
        )}
      </div>
      <p role="status" className="text-sm">
        {message}
      </p>
    </fieldset>
  );
}
