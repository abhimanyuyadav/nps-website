"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "@/convex/_generated/api";
import {
  historyGroups,
  campusPhoto,
  gatePhoto,
  type SchoolHistory,
  type HistoryGroup,
  type HistoryEntry,
} from "@/lib/content/school-history";
import { MediaEditorControl } from "./content-manager";
import { useMediaUpload } from "./use-media-upload";
import { AdminFeatureGate } from "./admin-gate";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "./ui";

const sections: Record<HistoryGroup, [string, string, string]> = {
  facts: ["School facts", "Fact", "Value"],
  milestones: ["Timeline", "Year or date", "What happened"],
  achievements: ["Achievements", "Achievement", "Details"],
  principals: ["Former principals", "Name", "Years served"],
  gallery: ["Historical gallery", "Photo caption", "More about the photo"],
};
const panel = "space-y-4 rounded-xl border border-slate-200 bg-white p-5";
type Saved = { content: SchoolHistory; revision: number; images: { id: string; url: string }[] };

function Photo({
  label,
  value,
  change,
  setBusy,
}: {
  label: string;
  value: string;
  change: (id: string) => void;
  setBusy: (v: boolean) => void;
}) {
  const upload = useMediaUpload();
  const [error, setError] = useState("");
  const local = value === campusPhoto || value === gatePhoto;
  return (
    <div className="space-y-2">
      <label className="block font-semibold">
        {label}
        <input
          className={inputClass}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
          onChange={async (e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (!file) return;
            if (!["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"].includes(file.type)) {
              setError("Choose a JPG, PNG, WebP, AVIF or GIF photo.");
              return;
            }
            setBusy(true);
            setError("");
            try {
              change(await upload(file, label, "history"));
            } catch (e) {
              setError(e instanceof Error ? e.message : "Upload failed. Try again.");
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      <MediaEditorControl
        field={{
          key: "historyPhoto",
          label: "Choose a photo from the media library",
          type: "media",
          mediaKind: "image",
        }}
        value={local ? "" : value}
        fallbackUrl={local ? value : ""}
        fallbackAlt={label}
        simplePhotoLabels
        onSelect={(asset) => change(String(asset?.storageId ?? ""))}
      />
      {value && (
        <button type="button" className="text-sm underline" onClick={() => change("")}>
          Remove this photo
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
function Editor({ saved }: { saved: Saved }) {
  const [h, set] = useState(saved.content);
  const [version, setVersion] = useState(saved.revision);
  const [busy, setBusy] = useState(false);
  const [message, say] = useState("");
  const save = useMutation(api.history.publish);
  function patch<K extends keyof SchoolHistory>(key: K, value: SchoolHistory[K]) {
    set((current) => ({ ...current, [key]: value }));
    say("");
  }
  const [expandedEntry, setExpandedEntry] = useState<number | null>(0);
  const section = useSearchParams()?.get("section") ?? "story";
  const selected =
    section === "journey" ? "milestones" : (historyGroups.find((group) => group === section) ?? "story");
  function selectSection(next: string, row: number = 0) {
    setExpandedEntry(row);
    const url = new URL(window.location.href);
    url.searchParams.set("section", next);
    window.history.pushState(null, "", url);
  }
  function photoEditor(key: "banner" | "beginningPhoto" | "journeyPhoto", label: string, target: string) {
    return (
      <details key={key} open={section === target || undefined}>
        <summary className="cursor-pointer font-semibold">{label}</summary>
        <Photo label={label} value={h[key]} change={(v) => patch(key, v)} setBusy={setBusy} />
      </details>
    );
  }
  function field(key: "title" | "introduction" | "story", label: string, max: number) {
    return (
      <label className="block font-semibold">
        {label}
        {key === "story" ? (
          <textarea
            className={inputClass}
            rows={6}
            required
            maxLength={max}
            value={h[key]}
            onChange={(e) => patch(key, e.target.value)}
          />
        ) : (
          <input
            required={key === "title"}
            className={inputClass}
            maxLength={max}
            value={h[key]}
            onChange={(e) => patch(key, e.target.value)}
          />
        )}
      </label>
    );
  }
  function rowChange(key: HistoryGroup, i: number, changes: Partial<HistoryEntry>) {
    set((current) => ({
      ...current,
      [key]: current[key].map((row, j) => (j === i ? { ...row, ...changes } : row)),
    }));
    say("");
  }
  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!h.title.trim()) {
          selectSection("story");
          say("Enter the page title before publishing.");
          return;
        }
        const incomplete = historyGroups.find((group) => h[group].some((entry) => !entry.label.trim()));
        if (incomplete) {
          selectSection(
            incomplete,
            h[incomplete].findIndex((entry) => !entry.label.trim()),
          );
          say("Complete the entry in " + sections[incomplete][0] + " before publishing.");
          return;
        }
        setBusy(true);
        say("");
        try {
          setVersion(await save({ content: h, revision: version }));
          say("History page published.");
        } catch (e) {
          say(
            e instanceof ConvexError && typeof e.data === "string"
              ? e.data
              : "Could not publish. Check your entries and try again.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <nav aria-label="History sections" className="flex flex-wrap gap-2">
          {(["story", ...historyGroups] as const).map((key) => (
            <button
              type="button"
              key={key}
              aria-pressed={selected === key}
              className={selected === key ? primaryButtonClass : secondaryButtonClass}
              onClick={() => selectSection(key)}
            >
              {key === "story" ? "Opening banner and school story" : sections[key][0]}
            </button>
          ))}
        </nav>
        {selected === "story" && (
          <section className={panel}>
            <h2 className="text-xl font-bold">Opening banner and school story</h2>
            {field("title", "Page title", 120)}
            {field("introduction", "Short introduction", 450)}
            {field("story", "The beginning", 7000)}
            {photoEditor("banner", "Banner photo", "banner")}
            {photoEditor("beginningPhoto", "Photo beside the school story", "beginning")}
          </section>
        )}
        {historyGroups
          .filter((group) => group === selected)
          .map((group) => (
            <section className={panel} key={group}>
              <h2 className="text-xl font-bold">{sections[group][0]}</h2>
              {group === "milestones" && photoEditor("journeyPhoto", "Photo beside the timeline", "journey")}
              {h[group].map((item, i) => (
                <div key={i} className="space-y-3 rounded-lg border p-4">
                  <button
                    type="button"
                    className="block w-full text-left font-semibold"
                    aria-expanded={expandedEntry === i}
                    onClick={() => setExpandedEntry(expandedEntry === i ? null : i)}
                  >
                    {item.label || sections[group][1]}{" "}
                    <span aria-hidden="true">{expandedEntry === i ? "▴" : "▾"}</span>
                  </button>
                  {expandedEntry === i && (
                    <div className="space-y-3">
                      <label className="block font-semibold">
                        {sections[group][1]}
                        <input
                          className={inputClass}
                          required
                          maxLength={160}
                          value={item.label}
                          onChange={(e) => rowChange(group, i, { label: e.target.value })}
                        />
                      </label>
                      <label className="block">
                        {sections[group][2]}
                        <textarea
                          className={inputClass}
                          rows={2}
                          maxLength={800}
                          value={item.detail}
                          onChange={(e) => rowChange(group, i, { detail: e.target.value })}
                        />
                      </label>
                      {(group === "principals" || group === "gallery") && (
                        <Photo
                          label={group === "gallery" ? "Gallery photo" : "Portrait (optional)"}
                          value={item.photo}
                          change={(v) => rowChange(group, i, { photo: v })}
                          setBusy={setBusy}
                        />
                      )}
                      <div className="flex flex-wrap gap-3">
                        {[-1, 1].map((step) => (
                          <button
                            type="button"
                            className={secondaryButtonClass}
                            key={step}
                            disabled={!h[group][i + step]}
                            onClick={() => {
                              const next = [...h[group]];
                              [next[i], next[i + step]] = [next[i + step], next[i]];
                              patch(group, next);
                              setExpandedEntry(i + step);
                            }}
                          >
                            Move {step < 0 ? "up" : "down"}
                          </button>
                        ))}
                        <button
                          type="button"
                          className={secondaryButtonClass}
                          onClick={() =>
                            patch(
                              group,
                              h[group].filter((_, j) => j !== i),
                            )
                          }
                        >
                          Remove entry
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={h[group].length >= 30}
                onClick={() => {
                  setExpandedEntry(h[group].length);
                  patch(group, [...h[group], { label: "", detail: "", photo: "" }]);
                }}
              >
                Add{" "}
                {
                  {
                    facts: "fact",
                    milestones: "milestone",
                    achievements: "achievement",
                    principals: "former principal",
                    gallery: "photo",
                  }[group]
                }
              </button>
            </section>
          ))}
        <button className={primaryButtonClass}>Publish history page</button>
      </fieldset>
      <p role="status">{busy ? "Saving…" : message}</p>
    </form>
  );
}
function Workspace() {
  const saved = useQuery(api.history.published, {});
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold">School history</h1>
      <p>
        Edit the school story, dates and photos. Publish when you are ready.{" "}
        <Link className="underline" href="/history">
          View History page
        </Link>
      </p>
      {saved ? <Editor saved={saved} /> : <p>Loading history…</p>}
    </div>
  );
}
export function HistoryManager() {
  return (
    <AdminFeatureGate requiredRoles={["admin", "publisher"]}>
      <Suspense fallback={<p>Loading history…</p>}>
        <Workspace />
      </Suspense>
    </AdminFeatureGate>
  );
}
