"use client";
import Image from "next/image";
import { api } from "@/convex/_generated/api";
import { useRecordPages, useRecordDetail } from "./use-record-access";

import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import {
  Archive,
  BookOpenText,
  Check,
  LoaderCircle,
  Search,
  ShieldAlert,
  UserRound,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useMemo, useState } from "react";
import Link from "next/link";
import { ArticleTextEditor } from "./article-text-editor";
import { ArticleCoverField, useArticleCover } from "@/components/forms/article-cover-field";
import { ADMIN_ACCESS_ROLES } from "@/lib/admin/authorization";
import { AdminFeatureGate } from "./admin-gate";
import {
  articleAdminApi,
  type AdminStudentArticle,
  type ModeratedStudentArticleStatus,
  type StudentArticleStatus,
} from "./convex-api";
import { formatDate } from "./content-manager";
import {
  EmptyState,
  Feedback,
  LoadingPanel,
  PaginationControls,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "./ui";
import { useModalAccessibility } from "./use-modal-accessibility";

const statuses: ModeratedStudentArticleStatus[] = ["submitted", "published", "rejected", "archived"];

export function ArticleReviewManager({ coverMode = false }: { coverMode?: boolean }) {
  return (
    <AdminFeatureGate requiredRoles={ADMIN_ACCESS_ROLES.adminOnly}>
      {!coverMode && <PhotoReview />}
      <ArticleReviewData coverMode={coverMode} />
    </AdminFeatureGate>
  );
}

function ArticleReviewData({ coverMode }: { coverMode: boolean }) {
  const [revisions, setRevisions] = useState(false);
  const [filter, setFilter] = useState<ModeratedStudentArticleStatus>(coverMode ? "published" : "submitted");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const {
    results,
    status: paginationStatus,
    loadMore,
  } = useRecordPages(
    articleAdminApi.listArticles,
    { status: filter, ...(filter === "submitted" ? { revisionsOnly: revisions } : {}) },
    {
      initialNumItems: 40,
    },
  );
  const selectedArticle = useRecordDetail(
    articleAdminApi.getArticle,
    selectedId ? { id: selectedId } : "skip",
  );
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return results;
    return results.filter((article) =>
      `${article.title} ${article.excerpt} ${article.category} ${article.author.name} ${article.author.email}`
        .toLowerCase()
        .includes(needle),
    );
  }, [query, results]);

  if (paginationStatus === "LoadingFirstPage") return <LoadingPanel label="Loading student articles" />;

  return (
    <section>
      {!coverMode && (
        <div className="mb-4 flex flex-wrap gap-2">
          <button type="button" className={!revisions ? primaryButtonClass : secondaryButtonClass}
            aria-pressed={!revisions} onClick={() => { setFilter("submitted"); setRevisions(false); setQuery(""); }}>
            Article review
          </button>
          <button type="button" className={revisions ? primaryButtonClass : secondaryButtonClass}
            aria-pressed={revisions} onClick={() => { setFilter("submitted"); setRevisions(true); setQuery(""); }}>
            Student edits
          </button>
          <Link className={secondaryButtonClass} href="/admin/articles?photo=cover">Edit published covers</Link>
        </div>
      )}
      {revisions && <p className="mb-3 text-sm text-slate-600">Review changes to published articles. You can replace the cover before approving. Readers keep seeing the current version until approval.</p>}
      {coverMode && (
        <p className="mb-3 text-sm text-slate-600">Choose the article whose cover you want to edit.</p>
      )}
      {feedback ? (
        <div className="mb-5">
          <Feedback kind={feedback.kind}>{feedback.text}</Feedback>
        </div>
      ) : null}

      <div className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:grid-cols-[minmax(0,1fr)_auto]">
        <label className="relative block text-xs font-bold text-slate-600">
          Search loaded articles
          <Search
            size={17}
            className="pointer-events-none absolute bottom-3.5 left-3.5 text-slate-400"
            aria-hidden="true"
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={`${inputClass} pl-10`}
            placeholder="Title, student, email, or category"
          />
        </label>
        {!revisions && <fieldset>
          <legend className="text-xs font-bold text-slate-600">Article status</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {statuses.map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={filter === status}
                onClick={() => {
                  setFilter(status);
                  setQuery("");
                }}
                className={filter === status ? primaryButtonClass : secondaryButtonClass}
              >
                {status === "submitted"
                  ? "Awaiting review"
                  : status === "published"
                    ? "Approved & published"
                    : humanize(status)}
              </button>
            ))}
          </div>
        </fieldset>}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={
            query
              ? "No matching student articles"
              : filter === "submitted"
                ? revisions ? "No student edits waiting for review" : "No articles waiting for review"
                : "No articles found"
          }
          description={
            query
              ? "Try a different title, student, email, or category."
              : filter === "submitted"
                ? revisions ? "Changes students send for approval will appear here." : "New student submissions will appear here for an administrator to review."
                : "No articles have this status."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,.9fr)_135px_155px_110px] gap-4 border-b border-slate-200 bg-slate-50 px-5 py-3 text-[10px] font-extrabold tracking-[.14em] text-slate-500 uppercase xl:grid">
            <span>Article</span>
            <span>Student</span>
            <span>Status</span>
            <span>Activity</span>
            <span className="text-right">Review</span>
          </div>
          {filtered.map((article) => (
            <article
              key={article._id}
              className="grid min-w-0 gap-4 border-b border-slate-100 p-4 last:border-0 sm:p-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,.9fr)_135px_155px_110px] xl:items-center"
            >
              <div className="min-w-0">
                <p className="line-clamp-2 text-sm font-extrabold text-slate-900">{article.title}</p>
                <p className="mt-1 line-clamp-1 text-xs text-slate-500">
                  {article.category} · {article.excerpt}
                </p>
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-700">{article.author.name}</p>
                <p className="mt-1 truncate text-xs text-slate-500">{article.author.email}</p>
              </div>
              <div className="flex items-center justify-between gap-3 xl:block">
                <span className="text-[10px] font-extrabold tracking-[.14em] text-slate-400 uppercase xl:hidden">
                  Status
                </span>
                <ArticleStatus value={article.status} />
              </div>
              <div className="flex items-center justify-between gap-3 xl:block">
                <span className="text-[10px] font-extrabold tracking-[.14em] text-slate-400 uppercase xl:hidden">
                  Activity
                </span>
                <time className="text-right text-xs text-slate-500 xl:text-left">
                  {formatDate(article.submittedAt ?? article.updatedAt)}
                </time>
              </div>
              <div className="grid gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedId(article._id)}
                  className={`${secondaryButtonClass} w-full xl:w-auto`}
                  aria-label={`Review ${article.title}`}
                >
                  <BookOpenText size={16} aria-hidden="true" />
                  Review
                </button>
                {article.status === "published" && article.slug && (
                  <Link
                    className="min-h-10 text-sm font-bold text-indigo-800 underline"
                    href={"/articles/" + encodeURIComponent(article.slug)}
                  >
                    View live article
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      <PaginationControls
        status={paginationStatus}
        loadedCount={results.length}
        noun="student articles"
        onLoadMore={() => loadMore(40)}
      />
      {selectedId && selectedArticle === undefined ? (
        <ArticleReviewLoading onClose={() => setSelectedId(null)} />
      ) : null}
      {selectedId && selectedArticle === null ? (
        <ArticleReviewUnavailable onClose={() => setSelectedId(null)} />
      ) : null}
      {selectedArticle ? (
        <ArticleReviewDialog
          coverMode={coverMode}
          article={selectedArticle}
          onPublished={() => {
            setRevisions(false);
            setFilter("published");
            setQuery("");
          }}
          onClose={() => setSelectedId(null)}
          onFeedback={setFeedback}
        />
      ) : null}
    </section>
  );
}

function ArticleReviewLoading({ onClose }: { onClose: () => void }) {
  const { dialogRef, onDialogKeyDown } = useModalAccessibility<HTMLDivElement>(true, onClose);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-slate-950/65 p-4 backdrop-blur-sm">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Loading article review"
        tabIndex={-1}
        onKeyDown={onDialogKeyDown}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4">
          <p className="flex items-center gap-3 text-sm font-bold text-slate-700">
            <LoaderCircle className="animate-spin text-sky-700" size={20} aria-hidden="true" />
            Loading the complete article…
          </p>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl hover:bg-slate-100"
            aria-label="Close article review"
          >
            <X aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

function ArticleReviewUnavailable({ onClose }: { onClose: () => void }) {
  const { dialogRef, onDialogKeyDown } = useModalAccessibility<HTMLDivElement>(true, onClose);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-slate-950/65 p-4 backdrop-blur-sm">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="article-unavailable-title"
        tabIndex={-1}
        onKeyDown={onDialogKeyDown}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
      >
        <h2 id="article-unavailable-title" className="text-xl font-black text-slate-950">
          This article is no longer available
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          It may have been removed. Close this message and refresh the list.
        </p>
        <button type="button" onClick={onClose} className={`${primaryButtonClass} mt-5 w-full`}>
          Close
        </button>
      </div>
    </div>
  );
}

type ReviewDecision = "approve" | "reject" | "archive" | "delete";

function ArticleReviewDialog({
  coverMode,
  article,
  onPublished,
  onClose,
  onFeedback,
}: {
  coverMode: boolean;
  article: AdminStudentArticle;
  onPublished: () => void;
  onClose: () => void;
  onFeedback: (feedback: { kind: "error" | "success"; text: string }) => void;
}) {
  const [note, setNote] = useState(article.status === "published" ? "" : (article.reviewNote ?? ""));
  const [decision, setDecision] = useState<ReviewDecision | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cover = useArticleCover("admin", article._id);
  const approve = useMutation(articleAdminApi.approve);
  const [editing, setEditing] = useState(false);
  const [reviewedVersion, setReviewedVersion] = useState(0);
  const remove = useMutation(articleAdminApi.remove);
  const reject = useMutation(articleAdminApi.reject);
  const archive = useMutation(articleAdminApi.archive);
  const { dialogRef, onDialogKeyDown } = useModalAccessibility<HTMLDivElement>(true, onClose);

  const coverRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!coverMode) return;
    const frame = window.requestAnimationFrame(() => {
      coverRef.current?.focus();
      coverRef.current?.scrollIntoView?.({ block: "center" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [coverMode, article._id]);
  function prepare(nextDecision: ReviewDecision) {
    if (nextDecision === "reject" && note.trim().length < 10) {
      setError("Add a reason of at least 10 characters so the student understands the decision.");
      return;
    }
    setError(null);
    setReviewedVersion(article.updatedAt);
    setDecision(nextDecision);
  }

  async function confirmDecision() {
    if (!decision) return;
    setBusy(true);
    setError(null);
    try {
      if (decision === "approve") {
        if (article.status === "submitted" && (cover.file || cover.pending)) {
          await cover.save(article._id, reviewedVersion);
        } else {
          await approve({ id: article._id, expectedUpdatedAt: reviewedVersion });
        }
        onPublished();
      }
      if (decision === "delete") await remove({ id: article._id, expectedUpdatedAt: reviewedVersion });
      if (decision === "reject")
        await reject({ id: article._id, expectedUpdatedAt: reviewedVersion, note: note.trim() });
      if (decision === "archive") {
        await archive({
          id: article._id,
          expectedUpdatedAt: reviewedVersion,
          ...(note.trim() ? { note: note.trim() } : {}),
        });
      }
      onFeedback({
        kind: "success",
        text:
          decision === "approve"
            ? `“${article.title}” is published in Student articles.`
            : decision === "reject"
              ? `“${article.title}” was rejected and the student can see the review note.`
              : decision === "delete"
                ? `“${article.title}” was permanently deleted.`
                : `“${article.title}” was removed from the public article collection.`,
      });
      onClose();
    } catch (caught) {
      setError(errorMessage(caught));
      setDecision(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-slate-950/65 p-4 backdrop-blur-sm">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="article-review-title"
        tabIndex={-1}
        onKeyDown={onDialogKeyDown}
        className="mx-auto my-4 w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl sm:my-8"
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-5 sm:px-7">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold tracking-[.17em] text-sky-700 uppercase">
              Review student article
            </p>
            <h2
              id="article-review-title"
              className="mt-2 text-2xl leading-tight font-black break-words text-slate-950"
            >
              {article.title}
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              By {article.author.name} · {article.category}
              {article.revisionOf && " · Edits to an existing article"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl hover:bg-slate-100"
            aria-label="Close article review"
          >
            <X aria-hidden="true" />
          </button>
        </header>

        {editing ? (
          <div className="p-5">
            <ArticleTextEditor
              article={article}
              onClose={() => setEditing(false)}
              onSaved={() => {
                onFeedback({ kind: "success", text: "Article changes saved." });
                onClose();
              }}
            />
          </div>
        ) : (
          <div className="grid min-w-0 gap-7 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="min-w-0">
              <div className="rounded-2xl bg-slate-50 p-5">
                <p className="text-[10px] font-extrabold tracking-[.14em] text-slate-500 uppercase">
                  Summary
                </p>
                <p className="mt-3 text-sm leading-7 text-slate-700">{article.excerpt}</p>
              </div>
              <div className="mt-7 space-y-5 text-base leading-8 text-slate-700">
                {article.body.split(/\n{2,}/).map((paragraph, index) => (
                  <p key={`${index}-${paragraph.slice(0, 40)}`} className="whitespace-pre-line">
                    {paragraph}
                  </p>
                ))}
              </div>
              {article.tags.length ? (
                <div className="mt-8 flex flex-wrap gap-2 border-t border-slate-200 pt-5">
                  {article.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            <aside className="space-y-5">
              <div ref={coverRef} tabIndex={-1}>
                <ArticleCoverField
                  cover={cover}
                  disabled={busy || (article.status !== "published" && article.status !== "submitted")}
                  current={
                    article.featuredImageUrl
                      ? { url: article.featuredImageUrl, alt: article.featuredImageAlt }
                      : undefined
                  }
                />
              </div>
              {article.revisionOf && article.slug && (
                <a className="text-sm font-bold underline" href={"/articles/" + encodeURIComponent(article.slug)} target="_blank" rel="noopener noreferrer">
                  Compare with the published article
                </a>
              )}
              {article.revisionOf && article.status === "submitted" && <p className="text-sm text-slate-600">Approve to save these edits and the selected cover. Without a new image, the published cover stays the same.</p>}
              {article.status === "published" && cover.file && (
                <button
                  type="button"
                  disabled={busy}
                  className={primaryButtonClass}
                  onClick={async () => {
                    setBusy(true);
                    setError(null);
                    try {
                      await cover.save(article._id, article.updatedAt);
                      onFeedback({ kind: "success", text: "Article cover updated." });
                      onClose();
                    } catch (e) {
                      setError(errorMessage(e));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Save cover
                </button>
              )}
              <div className="rounded-2xl border border-slate-200 p-5">
                <div className="flex items-start gap-3">
                  <UserRound size={19} className="mt-0.5 shrink-0 text-[#2e3192]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-extrabold text-slate-900">{article.author.name}</p>
                    <p className="mt-1 text-xs break-all text-slate-500">{article.author.email}</p>
                  </div>
                </div>
                {article.author.status !== "active" ? (
                  <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                    <ShieldAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                    This student account is {humanize(article.author.status)}. The website checks the
                    student’s account before it allows this action.
                  </p>
                ) : null}
                <dl className="mt-5 space-y-3 text-xs">
                  <div className="flex justify-between gap-4">
                    <dt className="font-bold text-slate-500">Status</dt>
                    <dd>
                      <ArticleStatus value={article.status} />
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="font-bold text-slate-500">Submitted</dt>
                    <dd className="text-right text-slate-700">
                      {article.submittedAt ? formatDate(article.submittedAt) : "Not submitted"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="font-bold text-slate-500">Updated</dt>
                    <dd className="text-right text-slate-700">{formatDate(article.updatedAt)}</dd>
                  </div>
                </dl>
              </div>

              {article.status === "submitted" || article.status === "published" ? (
                <div className="rounded-2xl border border-slate-200 p-5">
                  <label className="block text-sm font-extrabold text-slate-800">
                    {article.status === "submitted" ? "Review note" : "Archive note (optional)"}
                    <textarea
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      maxLength={1000}
                      className={`${inputClass} min-h-28 resize-y`}
                      placeholder={
                        article.status === "submitted"
                          ? "Required when rejecting this article"
                          : "Why is this article being archived?"
                      }
                    />
                  </label>
                  <div className="mt-2 flex items-start justify-between gap-4 text-xs leading-5 text-slate-500">
                    <p>
                      Approving puts the article on the website now. If you reject it, the student can read
                      your reason.
                    </p>
                    <span className="shrink-0 tabular-nums">{note.length}/1000</span>
                  </div>
                </div>
              ) : article.reviewNote ? (
                <div className="rounded-2xl border border-slate-200 p-5">
                  <p className="text-xs font-extrabold tracking-[.12em] text-slate-500 uppercase">
                    Review note
                  </p>
                  <p className="mt-2 text-sm leading-6 whitespace-pre-wrap text-slate-700">
                    {article.reviewNote}
                  </p>
                </div>
              ) : null}

              {error ? <Feedback>{error}</Feedback> : null}

              {decision ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4" role="alert">
                  <p className="text-sm font-extrabold text-amber-950">{decisionPrompt(decision)}</p>
                  <p className="mt-1 text-xs leading-5 text-amber-900">
                    {decision === "delete"
                      ? "This permanently deletes the article and its public page."
                      : article.title}
                  </p>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                    <button
                      type="button"
                      onClick={() => void confirmDecision()}
                      disabled={busy}
                      className={primaryButtonClass}
                    >
                      {busy ? <LoaderCircle className="animate-spin" size={16} /> : <Check size={16} />}
                      {busy ? "Saving…" : decision === "delete" ? "Delete permanently" : "Confirm decision"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDecision(null)}
                      disabled={busy}
                      className={secondaryButtonClass}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : article.status === "submitted" ? (
                <div className="grid gap-2">
                  <button
                    type="button"
                    disabled={cover.loaded !== article._id || busy}
                    onClick={() => prepare("approve")}
                    className={primaryButtonClass}
                  >
                    <Check size={16} aria-hidden="true" /> Approve and publish
                  </button>
                  <button
                    type="button"
                    onClick={() => prepare("reject")}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-bold text-red-700 transition hover:bg-red-50 focus:ring-4 focus:ring-red-100 focus:outline-none"
                  >
                    <XCircle size={16} aria-hidden="true" /> Reject with note
                  </button>
                </div>
              ) : article.status === "published" ? (
                <button
                  type="button"
                  onClick={() => prepare("archive")}
                  className={`${secondaryButtonClass} w-full`}
                >
                  <Archive size={16} aria-hidden="true" /> Archive article
                </button>
              ) : (
                article.canManageContent && !article.revisionOf && (
                  <button type="button" className={primaryButtonClass} onClick={() => prepare("approve")}>
                    Approve and publish
                  </button>
                )
              )}
              {article.canManageContent && !decision && (
                <div className="grid gap-2">
                  <button type="button" className={secondaryButtonClass} onClick={() => setEditing(true)}>
                    Edit article
                  </button>
                  <button
                    type="button"
                    className="min-h-11 rounded-xl border border-red-200 font-bold text-red-700"
                    onClick={() => prepare("delete")}
                  >
                    Delete article
                  </button>
                </div>
              )}
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

function ArticleStatus({ value }: { value: StudentArticleStatus }) {
  const styles =
    value === "published"
      ? "bg-emerald-50 text-emerald-700"
      : value === "submitted"
        ? "bg-sky-50 text-sky-800"
        : value === "rejected"
          ? "bg-red-50 text-red-700"
          : "bg-slate-100 text-slate-600";
  return (
    <span className={`inline-flex w-fit rounded-full px-2.5 py-1 text-xs font-extrabold ${styles}`}>
      {value === "submitted" ? "Awaiting review" : humanize(value)}
    </span>
  );
}

function decisionPrompt(decision: ReviewDecision) {
  if (decision === "delete") return "Permanently delete this article?";
  if (decision === "approve") return "Publish this student article now?";
  if (decision === "reject") return "Reject this article and send the review note?";
  return "Archive this article and remove it from the public website?";
}

function humanize(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Your review could not be saved. Try again.";
}

function PhotoReview(){
  const photos=useQuery(api.studentProfiles.pendingPhotos,{});
  const review=useMutation(api.studentProfiles.reviewPhoto);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  if(!photos) return null;
  if(!photos.length) return <p className="mb-4 text-sm text-slate-600">No author photos waiting for approval.</p>;
  return <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5">
    <h2 className="font-bold">Author photos waiting for approval</h2>
    <p className="text-sm text-slate-600">Approve only photos the school has permission to publish. More photos appear as you review these.</p>
    {error && <p role="alert">{error}</p>}
    {photos.map(p=><div key={p.reviewId} className="flex flex-wrap items-center gap-3 border-b border-slate-100 py-3">
      <Image unoptimized width={96} height={96} alt="Submitted author photo" src={"data:image/webp;base64,"+p.photo} className="rounded-xl"/>
      <strong className="mr-auto">{p.name}</strong>
      {[true,false].map(approve=><button type="button" key={String(approve)} disabled={busy}
        className={approve?primaryButtonClass:secondaryButtonClass} onClick={async()=>{
          setBusy(true);setError("");
          try{await review({id:p.id,reviewId:p.reviewId,approve});}
          catch{setError("Could not review this photo. Check for a newer photo and try again.");}
          finally{setBusy(false);}
        }}>{approve?"Approve photo":"Decline"}</button>)}
    </div>)}
  </section>
}
