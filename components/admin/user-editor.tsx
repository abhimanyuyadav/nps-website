"use client";

import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { LoaderCircle, Shield, UserCheck, UserX, X } from "lucide-react";
import { useState, type FormEvent } from "react";

import { adminApi, type AdminRecord } from "./convex-api";

import { Feedback, inputClass, primaryButtonClass, secondaryButtonClass } from "./ui";
import { useModalAccessibility } from "./use-modal-accessibility";

const roles = ["admin", "publisher", "editor", "admissions"] as const;
const statuses = ["active", "pending", "suspended"] as const;

export function UserEditor({
  user,
  onClose,
  onFeedback,
}: {
  user: AdminRecord;
  onClose: () => void;
  onFeedback: (feedback: { kind: "error" | "success"; text: string }) => void;
}) {
  // Keep the access seen at open time even when the directory refreshes.
  const [original] = useState(() => ({
    roles: Array.isArray(user.roles) ? user.roles.map(String) : [],
    status: String(user.status ?? "pending"),
  }));
  const [selectedRoles, setSelectedRoles] = useState<string[]>(original.roles);
  const [status, setStatus] = useState(original.status);
  const [confirmWebsiteAccess, setConfirmWebsiteAccess] = useState(false);
  const [confirmAdminAccess, setConfirmAdminAccess] = useState(false);
  const grantingAdmin = selectedRoles.includes("admin") &&
    (!original.roles.includes("admin") || (status === "active" && original.status !== "active"));
  const switchingToWebsite =
    Boolean(user.hasEmployeeRecord) &&
    !selectedRoles.includes("admin") &&
    selectedRoles.some((role) => !original.roles.includes(role));
  const needsConfirmation = (grantingAdmin && !confirmAdminAccess) ||
    (switchingToWebsite && !confirmWebsiteAccess);
  function resetConfirmation() {
    setConfirmWebsiteAccess(false);
    setConfirmAdminAccess(false);
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = useMutation(adminApi.updateUser);
  const { dialogRef, onDialogKeyDown } = useModalAccessibility<HTMLFormElement>(true, onClose);
  function toggle(role: string) {
    resetConfirmation();
    setSelectedRoles((current) =>
      current.includes(role) ? current.filter((item) => item !== role) : [...current, role],
    );
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || needsConfirmation) return;
    if (selectedRoles.length === 0 && status === "active" && !user.hasEmployeeRecord) {
      setError("Active staff must have at least one role.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await update({
        userId: user._id,
        expectedAccess: original,
        confirmAdminAccess: grantingAdmin && confirmAdminAccess,
        roles: selectedRoles,
        status,
        confirmWebsiteAccess: switchingToWebsite && confirmWebsiteAccess,
      });
      onFeedback({
        kind: "success",
        text: `${String(user.name ?? "Staff account")} access updated and audited.`,
      });
      onClose();
    } catch (caught) {
      const detail = caught instanceof ConvexError ? caught.data : null;
      setError(typeof detail === "string" ? detail : typeof detail?.message === "string"
        ? detail.message : "Staff access could not be saved. Reopen the editor and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm sm:items-center">
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="access-editor-title"
        tabIndex={-1}
        onKeyDown={onDialogKeyDown}
        onSubmit={save}
        className="my-4 w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl sm:p-8"
      >
        <div className="flex justify-between gap-4">
          <div>
            <p className="text-[10px] font-extrabold tracking-[.17em] text-sky-700 uppercase">
              Access control
            </p>
            <h2 id="access-editor-title" className="mt-2 text-2xl font-black">
              Edit staff access
            </h2>
            <p className="mt-1 text-sm break-all text-slate-500">{String(user.email ?? "")}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg p-2 hover:bg-slate-100"
            aria-label="Close access editor"
          >
            <X />
          </button>
        </div>
        {error && (
          <div className="mt-5">
            <Feedback>{error}</Feedback>
          </div>
        )}
        <fieldset className="mt-6">
          <legend className="text-sm font-extrabold">Roles</legend>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Choose only the roles this staff member needs for their work.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {roles.map((role) => (
              <label
                key={role}
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm font-bold capitalize"
              >
                <input
                  type="checkbox"
                  checked={selectedRoles.includes(role)}
                  onChange={() => toggle(role)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-700"
                />
                <Shield size={15} className="text-slate-400" />
                {role === "admin" ? "Super Admin" : role}
              </label>
            ))}
          </div>
        </fieldset>
        {grantingAdmin && (
          <label className="mt-4 block rounded-xl bg-amber-50 p-3 text-sm">
            <input
              type="checkbox"
              checked={confirmAdminAccess}
              onChange={(e) => setConfirmAdminAccess(e.target.checked)}
              required
            />{" "}
            I confirm this staff member should have full Super Admin access, including managing other staff.
          </label>
        )}
        {switchingToWebsite && (
          <label className="mt-4 block rounded-xl bg-amber-50 p-3 text-sm">
            <input
              type="checkbox"
              checked={confirmWebsiteAccess}
              onChange={(e) => setConfirmWebsiteAccess(e.target.checked)}
              required
            />{" "}
            Switch this staff member from their department workspace to school-wide website duties.
          </label>
        )}
        <label className="mt-5 block text-sm font-bold">
          Account status
          <select className={inputClass} value={status} onChange={(event) => {
            resetConfirmation();
            setStatus(event.target.value);
          }}>
            {statuses.map((value) => (
              <option key={value} value={value}>
                {capitalize(value)}
              </option>
            ))}
          </select>
        </label>
        {status === "suspended" && (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">
            <UserX className="mt-0.5 shrink-0" size={15} />
            Suspending this account blocks access to school data. To also block sign-in, update the account in
            Clerk.
          </p>
        )}
        <div className="mt-7 flex flex-col-reverse justify-end gap-3 sm:flex-row">
          <button type="button" onClick={onClose} className={`${secondaryButtonClass} w-full sm:w-auto`}>
            Cancel
          </button>
          <button disabled={busy || needsConfirmation} className={`${primaryButtonClass} w-full sm:w-auto`}>
            {busy ? <LoaderCircle className="animate-spin" size={16} /> : <UserCheck size={16} />}
            {busy ? "Saving…" : "Save access"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function AccountStatus({ value }: { value: string }) {
  const style =
    value === "active"
      ? "bg-emerald-50 text-emerald-700"
      : value === "suspended"
        ? "bg-red-50 text-red-700"
        : "bg-amber-50 text-amber-800";
  return (
    <span className={`w-fit rounded-full px-2.5 py-1 text-xs font-extrabold capitalize ${style}`}>
      {value}
    </span>
  );
}
function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
