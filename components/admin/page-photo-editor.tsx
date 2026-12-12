"use client";
import Link from "next/link";
import { useState } from "react";
import { makeFunctionReference } from "convex/server";
import { useQuery, useMutation } from "convex/react";
import { usersApi } from "./convex-api";
import { AdminFeatureGate } from "./admin-gate";
import { MediaEditorControl } from "./content-manager";
import { Feedback, inputClass, primaryButtonClass } from "./ui";
import { useMediaUpload } from "./use-media-upload";

const currentPhoto = makeFunctionReference<
  "query",
  { path: string },
  { storageId: string; url: string | null } | null
>("pageBannerPhotos:current");
const publishPhoto = makeFunctionReference<"mutation", { path: string; storageId: string | null }, null>(
  "pageBannerPhotos:publish",
);
const photoEditors = [
  ["Homepage slides", "/admin/home-sections?section=hero"],
  ["Homepage introduction", "/admin/home-sections?section=about"],
  ["Website page banners", "/admin/pages?photo=heroImageId"],
  ["School life", "/admin/pages?section=campus-life#school-life-photo"],
  ["Departments", "/admin/departments#department-photo"],
  ["School history", "/admin/history"],
  ["Facility photos", "/admin/facilities?photo=imageId"],
  ["Gallery photos", "/admin/gallery#gallery-items"],
  ["Album covers", "/admin/gallery?photo=coverImageId"],
  ["News banner", "/admin/news?photo=banner#news-photo"],
  ["Student articles banner", "/admin/articles?photo=banner#student-articles-photo"],
  ["Student article covers", "/admin/articles?photo=cover"],
] as const;
type Choice = { path: string; label: string };
export function PagePhotoEditor({ choices }: { choices: Choice[] }) {
  const [path, setPath] = useState(choices[0].path);
  return (
    <AdminFeatureGate requiredRoles={["admin", "publisher"]}>
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h1 className="text-xl font-black">Page background photos</h1>
        <label className="block text-sm font-bold">
          Choose the page
          <select className={inputClass} value={path} onChange={(e) => setPath(e.target.value)}>
            {choices.map((p) => (
              <option key={p.path} value={p.path}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <PhotoField key={path} path={path} />
        <MorePhotoEditors />
      </section>
    </AdminFeatureGate>
  );
}
function MorePhotoEditors() {
  const user = useQuery(usersApi.current, {});
  return (
    <details className="border-t border-slate-200 pt-4">
      <summary className="cursor-pointer font-bold">More photo editors</summary>
      <p className="mt-3 text-sm text-slate-600">
        For editors that ask you to choose an uploaded photo, add it to the{" "}
        <Link href="/admin/media" className="font-bold text-sky-800 underline">
          media library
        </Link>{" "}
        first.
      </p>
      <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        {photoEditors
          .filter(
            ([, href]) =>
              !href.startsWith("/admin/articles") ||
              (Array.isArray(user?.roles) && user.roles.includes("admin")),
          )
          .map(([title, href]) => (
            <Link key={href} href={href} className="font-bold text-sky-800 underline">
              {title}
            </Link>
          ))}
      </div>
    </details>
  );
}
function PhotoField({ path }: { path: string }) {
  const saved = useQuery(currentPhoto, { path });
  const publish = useMutation(publishPhoto),
    upload = useMediaUpload();
  const [selection, setSelection] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  async function select(file: File) {
    if (
      !["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"].includes(file.type) ||
      !file.size ||
      file.size > 20 * 1024 * 1024
    ) {
      setFeedback({ kind: "error", text: "Choose a JPG, PNG, WebP, AVIF or GIF up to 20 MB." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      setSelection(await upload(file, "", "page-banners"));
      setFeedback({ kind: "success", text: "Photo uploaded. Select Publish photo when you are ready." });
    } catch {
      setFeedback({ kind: "error", text: "The upload failed. Please try again." });
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (selection === null) return;
    setBusy(true);
    setFeedback(null);
    try {
      await publish({ path, storageId: selection || null });
      setSelection(null);
      setFeedback({
        kind: "success",
        text: "Photo settings saved. The public page may take a minute to update.",
      });
    } catch {
      setFeedback({ kind: "error", text: "The change could not be published. Please try again." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Link className="font-bold text-sky-800 underline" href={path.split("#")[0]}>
        View this page
      </Link>
      <fieldset className="space-y-4" disabled={busy || saved === undefined}>
        <label className="block text-sm font-bold">
          Upload a school photo
          <input
            type="file"
            className={inputClass}
            accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (file) void select(file);
            }}
          />
        </label>
        <MediaEditorControl
          simplePhotoLabels
          field={{ key: "storageId", label: "Choose an uploaded photo", type: "media", mediaKind: "image" }}
          value={selection ?? saved?.storageId ?? ""}
          fallbackUrl={selection === null ? (saved?.url ?? "") : ""}
          fallbackAlt="Page background preview"
          onSelect={(asset) => {
            setSelection(String(asset?.storageId ?? ""));
            setFeedback(null);
          }}
        />
        <button className={primaryButtonClass} disabled={selection === null} onClick={() => void save()}>
          Publish photo
        </button>
        {(selection ?? saved?.storageId) && (
          <button className="ml-4 text-sm font-bold text-sky-800" onClick={() => setSelection("")}>
            Use the original photo or background
          </button>
        )}
      </fieldset>
      <p className="text-sm text-slate-600">
        Only the selected photo will change. Resetting it brings back the original photo or the school-blue
        background.
      </p>
      {busy && <p role="status">Saving…</p>}
      {feedback && <Feedback kind={feedback.kind}>{feedback.text}</Feedback>}
    </>
  );
}
