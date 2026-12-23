"use client";
import { SchoolAnswerFields } from "@/components/forms/school-response-form";
import { formTemplates, type FormTemplate } from "@/lib/admin/school-form-templates";
import { useRecordPages } from "./use-record-access";
import { makeFunctionReference, type PaginationOptions, type PaginationResult } from "convex/server";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import type { SchoolField } from "@/convex/lib/schoolFormFields";
import { AdminFeatureGate } from "./admin-gate";
import { PageHeading } from "./page-heading";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "./ui";

const panel = "space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7";
const blank = (): SchoolField => ({ label: "", kind: "text", required: true, options: [] });
function message(e: unknown) {
  return e instanceof ConvexError && typeof e.data?.message === "string"
    ? e.data.message
    : "Could not save. Check your connection and try again.";
}
function Editor({
  form,
  template,
  done,
  cancel,
}: {
  form?: Doc<"schoolForms">;
  template: FormTemplate;
  done: (id: Id<"schoolForms">, notice: string) => void;
  cancel: () => void;
}) {
  const save = useMutation(api.schoolForms.saveDraft);
  const [original] = useState(form);
  const initial = original ?? formTemplates[template];
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [fields, setFields] = useState<SchoolField[]>(initial.fields);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const draft = !original || original.status === "draft";
  const edit = (i: number, patch: Partial<SchoolField>) =>
    setFields((list) => list.map((f, j) => (i === j ? { ...f, ...patch } : f)));
  async function persist(publish = false) {
    setBusy(true);
    setError("");
    try {
      const id = await save({
        id: original?._id,
        revision: original?.revision,
        title,
        description,
        fields,
        publish,
      });
      done(id, publish ? "Form published." : draft ? "Draft saved." : "Changes saved.");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const button = (e.nativeEvent as SubmitEvent).submitter;
    if (button?.getAttribute("value") === "save") {
      void persist();
      return;
    }
    setError("");
    setPreview(true);
  }
  if (preview)
    return (
      <section className={panel}>
        <h2 className="text-xl font-bold">Preview</h2>
        <div className="mx-auto max-w-3xl">
          <h3 className="text-3xl font-extrabold text-indigo-950">{title}</h3>
          <p className="mt-3 whitespace-pre-line text-slate-700">{description}</p>
          <div className="mt-8 space-y-5 rounded-2xl border bg-white p-5 sm:p-8">
            <SchoolAnswerFields fields={fields} />
            <button disabled className={secondaryButtonClass}>
              Send answers
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button disabled={busy} className={secondaryButtonClass} onClick={() => setPreview(false)}>
            Back to questions
          </button>
          {draft && (
            <button disabled={busy} className={secondaryButtonClass} onClick={() => void persist()}>
              Save draft
            </button>
          )}
          <button disabled={busy} className={primaryButtonClass} onClick={() => void persist(draft)}>
            {draft ? "Publish form" : "Save changes"}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </section>
    );
  return (
    <form className={panel} onSubmit={submit}>
      <h2 className="text-xl font-bold">{original ? "Edit form" : "Create a form"}</h2>
      <label className="block font-semibold">
        Form title
        <input
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={inputClass}
          maxLength={120}
          required
        />
      </label>
      <label className="block font-semibold">
        Instructions
        <textarea
          name="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={inputClass}
          maxLength={1500}
          rows={2}
        />
      </label>
      {fields.map((f, i) => (
        <fieldset key={i} className="space-y-3 rounded-xl border p-4">
          <legend className="px-2 font-bold">Question {i + 1}</legend>
          <label className="block">
            Question text
            <input
              required
              className={inputClass}
              value={f.label}
              maxLength={150}
              onChange={(e) => edit(i, { label: e.target.value })}
            />
          </label>
          <label className="block">
            Answer type
            <select
              className={inputClass}
              value={f.kind}
              onChange={(e) => edit(i, { kind: e.target.value as SchoolField["kind"] })}
            >
              <option value="text">Short answer</option>
              <option value="paragraph">Long answer</option>
              <option value="choice">Choose one</option>
              <option value="date">Date</option>
            </select>
          </label>
          {f.kind === "choice" && (
            <label className="block">
              Choices, one per line
              <textarea
                required
                className={inputClass}
                rows={3}
                value={f.options.join("\n")}
                onChange={(e) => edit(i, { options: e.target.value.split("\n") })}
              />
            </label>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label>
              <input
                type="checkbox"
                checked={f.required}
                onChange={(e) => edit(i, { required: e.target.checked })}
              />{" "}
              This question must be answered
            </label>
            {fields.length > 1 && (
              <>
                {" "}
                {[-1, 1].map((step) => (
                  <button
                    key={step}
                    type="button"
                    className={secondaryButtonClass}
                    disabled={!fields[i + step]}
                    aria-label={`Move question ${i + 1} ${step < 0 ? "up" : "down"}`}
                    onClick={() =>
                      setFields((list) => {
                        const next = [...list];
                        [next[i], next[i + step]] = [next[i + step], next[i]];
                        return next;
                      })
                    }
                  >
                    {step < 0 ? "Move up" : "Move down"}
                  </button>
                ))}
                <button
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => setFields(fields.filter((_, j) => j !== i))}
                >
                  Remove question
                </button>
              </>
            )}
          </div>
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={secondaryButtonClass}
          disabled={fields.length >= 20}
          onClick={() => setFields([...fields, blank()])}
        >
          Add question
        </button>
        <button type="submit" value="preview" className={primaryButtonClass} disabled={busy}>
          Preview
        </button>
        <button type="submit" value="save" className={secondaryButtonClass} disabled={busy}>
          {draft ? "Save draft" : "Save changes"}
        </button>
        <button type="button" className={secondaryButtonClass} disabled={busy} onClick={cancel}>
          Cancel
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

const formResponseList = makeFunctionReference<
  "query",
  { id: Id<"schoolForms">; paginationOpts: PaginationOptions },
  PaginationResult<Doc<"schoolResponses">>
>("schoolForms:responses");
function Responses({ form }: { form: Doc<"schoolForms"> }) {
  const { results, status, loadMore } = useRecordPages(
    formResponseList,
    { id: form._id },
    { initialNumItems: 20 },
  );
  return (
    <section className={panel}>
      <h3 className="text-lg font-bold">Responses</h3>
      {results.map((r) => (
        <details key={r._id} className="rounded-lg border p-3">
          <summary className="cursor-pointer font-semibold">
            {r.reference} · {r.email}
          </summary>
          <p className="mt-2 text-sm">{new Date(r._creationTime).toLocaleString()}</p>
          <dl>
            {r.answers.map((a, i) => (
              <div className="my-3" key={i}>
                <dt className="font-bold">
                  {r.questionLabels?.[i] ?? form.originalLabels?.[i] ?? form.fields[i]?.label}
                </dt>
                <dd className="break-words whitespace-pre-wrap">{a || "No answer"}</dd>
              </div>
            ))}
          </dl>
        </details>
      ))}
      {!results.length && (
        <p>{status === "LoadingFirstPage" ? "Loading responses..." : "No responses yet."}</p>
      )}
      {status === "CanLoadMore" && (
        <button className={secondaryButtonClass} onClick={() => loadMore(20)}>
          Load more responses
        </button>
      )}
    </section>
  );
}

function MailSettings() {
  const data = useQuery(api.schoolForms.mailSettings, {}),
    save = useMutation(api.schoolForms.saveMail);
  const [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      values = new FormData(form);
    setBusy(true);
    setStatus("");
    try {
      const key = String(values.get("key") || "").trim();
      let sealedKey: string | undefined;
      if (key) {
        const result = await fetch("/admin/forms/mail-key", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key }),
        });
        if (!result.ok)
          throw new Error(
            "The email key could not be saved securely. Check the key and make sure you are signed in.",
          );
        sealedKey = (await result.json()).sealedKey;
        if (!sealedKey) throw new Error("The email key could not be saved securely. Try again.");
      }
      await save({ sender: String(values.get("sender")), staff: String(values.get("staff")), sealedKey });
      const input = form.elements.namedItem("key") as HTMLInputElement;
      input.value = "";
      setStatus(sealedKey || data?.hasKey
        ? "Email settings saved. Check delivery in Settings under Security alerts."
        : "Addresses saved. Add a Resend key before sending email.");
    } catch (e) {
      setStatus(e instanceof Error && !(e instanceof ConvexError) ? e.message : message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className={panel}>
      <summary className="cursor-pointer text-lg font-bold">School email settings</summary>
      {data && (
        <form onSubmit={submit} className="space-y-4">
          <p>
            {data.hasKey
              ? "An email key is saved. Check Background jobs to see whether emails were sent."
              : "To start sending email, save the approved sender address, the staff email address, and the Resend key."}
          </p>
          <label className="block">
            Sender email address (on the domain verified in Resend)
            <input type="email" name="sender" required className={inputClass} defaultValue={data.sender} />
          </label>
          <label className="block">
            Staff email address for alerts
            <input type="email" name="staff" required className={inputClass} defaultValue={data.staff} />
          </label>
          <label className="block">
            {data.hasKey
              ? "New Resend key (leave blank to keep the current key)"
              : "Resend sending key (can be added later)"}
            <input type="password" autoComplete="new-password" name="key" className={inputClass} />
          </label>
          <button disabled={busy} className={primaryButtonClass}>
            Save email settings
          </button>
          <p role="status">{status}</p>
        </form>
      )}
    </details>
  );
}

function Workspace() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.schoolForms.staffList,
    {},
    { initialNumItems: 30 },
  );
  const change = useMutation(api.schoolForms.setStatus);
  const [selection, select] = useState<string>(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const current = results.find((f) => f._id === selection);
  const remove = useMutation(api.schoolForms.remove);
  const hasAnswers = useQuery(api.schoolForms.hasResponses, current ? { id: current._id } : "skip");
  const [template, setTemplate] = useState<FormTemplate | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<{
    id: Id<"schoolForms">;
    revision: number;
    action: "archive" | "delete";
  } | null>(null);
  function choose(id: string) {
    select(id);
    setTemplate(null);
    setEditing(false);
    setConfirm(null);
    setNotice("");
  }
  async function finishRemoval() {
    if (!confirm) return;
    setBusy(true);
    try {
      await remove(confirm);
      choose(confirm.action === "archive" ? confirm.id : "");
      setNotice(
        confirm.action === "archive" ? "Form archived. You can still read its answers." : "Form deleted.",
      );
    } catch (e) {
      setNotice(message(e));
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  }
  async function update(f: Doc<"schoolForms">) {
    setBusy(true);
    setNotice("");
    try {
      await change({ id: f._id, revision: f.revision, status: f.status === "open" ? "closed" : "open" });
      setNotice(f.status === "open" ? "Form closed." : "Form published.");
    } catch (e) {
      setNotice(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-5">
      <PageHeading
        eyebrow="School office"
        title="School forms"
        description="Publish forms for families and review their responses."
      />
      <MailSettings />
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Your forms</h2>
          <button
            className={primaryButtonClass}
            onClick={() => {
              choose("new");
            }}
          >
            Create form
          </button>
        </div>
        {!results.length && <p>{status === "LoadingFirstPage" ? "Loading forms..." : "No forms yet."}</p>}
        {results.map((f) => (
          <button
            key={f._id}
            aria-label={`${f.title} ${f.status}`}
            className="flex w-full items-center justify-between gap-3 border-t py-3 text-left"
            onClick={() => {
              choose(f._id);
            }}
          >
            <strong>{f.title}</strong>
            <span className="capitalize">{f.status}</span>
          </button>
        ))}
        {status === "CanLoadMore" && (
          <button onClick={() => loadMore(30)} className={secondaryButtonClass}>
            Load more forms
          </button>
        )}
      </section>
      {selection === "new" && !template && (
        <section className={panel}>
          <h2 className="text-xl font-bold">Choose a starting point</h2>
          <div className="flex flex-wrap gap-3">
            {(Object.keys(formTemplates) as FormTemplate[]).map((key) => (
              <button key={key} className={secondaryButtonClass} onClick={() => setTemplate(key)}>
                {formTemplates[key].title || "Blank form"}
              </button>
            ))}
          </div>
        </section>
      )}
      {((selection === "new" && template) || (current && editing)) && (
        <Editor
          key={current?._id ?? template}
          form={current}
          template={template ?? "blank"}
          cancel={() => choose(current?._id ?? "new")}
          done={(id, msg) => {
            choose(id);
            setNotice(msg);
          }}
        />
      )}
      {current && !editing && (
        <section className={panel}>
          <h2 className="text-xl font-bold">{current.title}</h2>
          <p>
            {current.status === "draft"
              ? "Publish this form so families can find it on the forms page and the homepage."
              : current.status === "open"
                ? "This form is accepting responses."
                : current.status === "archived"
                  ? "Archived. Staff can still read earlier answers."
                  : "This form is closed. Staff can still read its responses."}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            {current.status !== "archived" && (
              <>
                <button
                  className={secondaryButtonClass}
                  disabled={busy}
                  onClick={() => {
                    setEditing(true);
                    setConfirm(null);
                    setNotice("");
                  }}
                >
                  Edit form
                </button>
                <button className={primaryButtonClass} disabled={busy} onClick={() => update(current)}>
                  {current.status === "draft"
                    ? "Publish form"
                    : current.status === "open"
                      ? "Close form"
                      : "Reopen form"}
                </button>
              </>
            )}
            {hasAnswers !== undefined && (!hasAnswers || current.status !== "archived") && (
              <button
                disabled={busy}
                className={secondaryButtonClass}
                onClick={() =>
                  setConfirm({
                    id: current._id,
                    revision: current.revision,
                    action: hasAnswers ? "archive" : "delete",
                  })
                }
              >
                {hasAnswers ? "Archive form" : "Delete form"}
              </button>
            )}
            {current.status === "open" && (
              <Link href={"/forms/" + current._id} className="underline">
                View public form
              </Link>
            )}
          </div>
          {confirm && (
            <div className="space-y-3 rounded-xl border p-4">
              <p>
                {confirm.action === "archive"
                  ? "Archive this form and keep its answers?"
                  : "Delete this form? It has no answers. This cannot be undone."}
              </p>
              <button className={primaryButtonClass} disabled={busy} onClick={finishRemoval}>
                {confirm.action === "archive" ? "Yes, archive" : "Yes, delete"}
              </button>{" "}
              <button className={secondaryButtonClass} disabled={busy} onClick={() => setConfirm(null)}>
                Cancel
              </button>
            </div>
          )}
        </section>
      )}
      {notice && <p role="status">{notice}</p>}
      {current && current.status !== "draft" && <Responses form={current} />}
    </div>
  );
}
export function SchoolFormsAdmin() {
  return (
    <AdminFeatureGate requiredRoles={["admin"]}>
      <Workspace />
    </AdminFeatureGate>
  );
}
