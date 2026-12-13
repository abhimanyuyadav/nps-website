"use client";
import Link from "next/link";
import { useAction } from "convex/react";
import { makeFunctionReference, type FunctionReturnType } from "convex/server";
import { ArrowLeft, ListFilter, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, type internal } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useRecordDetail } from "./use-record-access";
import { adminApi } from "./convex-api";
import { UserEditor, AccountStatus } from "./user-editor";
import { LoadingPanel, inputClass, primaryButtonClass, secondaryButtonClass } from "./ui";

type Directory = FunctionReturnType<typeof internal.staffPermissions.directory>;
type Row = Directory["rows"][number];
type Role = NonNullable<Row["employee"]>["role"];
const ref = makeFunctionReference<"query", Record<string, never>, Directory>("staffPermissions:directory");
const names = {
  admin: "Super Admin",
  hod: "Head of Department",
  coordinator: "Coordinator",
  teacher: "Teacher",
  staff: "General Staff",
  publisher: "Publisher",
  editor: "Editor",
  admissions: "Admissions",
};
const descriptions = {
  admin: "Manages staff, access and school settings.",
  hod: "Manages information and activities in their department and sees its teachers.",
  coordinator: "Updates activities in their assigned department.",
  teacher: "Manages their own contact details and account photo.",
  staff: "Manages their own contact details and account photo.",
};
const schoolRoles = ["hod", "coordinator", "teacher", "staff"] as const;
const tabs = ["Staff directory", "Departments", "Roles & permissions", "Invitations"] as const;
const panel = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const field = "block text-sm font-bold text-slate-700";
const options = schoolRoles.map((role) => (
  <option key={role} value={role}>
    {names[role]}
  </option>
));

type IssuedCode = { id: string; code: string } | null;
export function StaffDirectory() {
  const [issued, setIssued] = useState<IssuedCode>(null);
  const [addedEmployee, setAddedEmployee] = useState<Id<"employees"> | null>(null);
  const data = useRecordDetail(ref, {});
  const [tab, setTab] = useState<(typeof tabs)[number]>("Staff directory");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [dept, setDept] = useState("");
  const [status, setStatus] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [access, setAccess] = useState(false);
  const [feedback, setFeedback] = useState("");
  const selectedRow = data?.rows.find((r) => r.id === selected);
  const details = useRecordDetail(
    adminApi.getStaffRecord,
    selectedRow?.userId && tab === "Staff directory" ? { id: selectedRow.userId } : "skip",
  );
  if (!data) return <LoadingPanel label="Loading staff directory" />;
  const { rows, departments } = data;
  const departmentName = (id?: string) => departments.find((d) => d.id === id)?.name;
  const filtered = rows.filter((r) => {
    const keyword = [r.name, r.email, r.employee?.staffNumber, departmentName(r.employee?.departmentId)]
      .join(" ")
      .toLowerCase();
    return (
      keyword.includes(search.trim().toLowerCase()) &&
      (!role || (!r.roles.length && r.employee?.role === role) || r.roles.some((x) => x === role)) &&
      (!dept || r.employee?.departmentId === dept) &&
      (!status || r.status === status)
    );
  });
  const lastPage = Math.max(0, Math.ceil(filtered.length / 10) - 1);
  const activePage = Math.min(page, lastPage);

  const deptOptions = departments.map((d) => (
    <option key={d.id} value={d.id}>
      {d.name}
    </option>
  ));
  const filterCount = [role, dept, status].filter(Boolean).length;
  function openSection(section: (typeof tabs)[number]) {
    setAddedEmployee(null);
    setSelected(null);
    setAccess(false);
    setToolsOpen(false);
    setFeedback("");
    setTab(section);
  }
  function showDept(id: string) {
    setFiltersOpen(true);
    setDept(id);
    setRole("");
    setSearch("");
    setStatus("");
    setPage(0);
    setTab("Staff directory");
  }
  return (
    <div className="space-y-5">
      {(tab !== "Staff directory" || selectedRow) && (
        <button className={secondaryButtonClass} onClick={() => openSection("Staff directory")}>
          <ArrowLeft aria-hidden size={16} /> Back to staff list
        </button>
      )}
      {feedback && <p role="status">{feedback}</p>}
      {tab === "Staff directory" && !selectedRow && (
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-extrabold">
              Staff list <span className="ml-1 text-sm font-normal text-slate-600">({rows.length})</span>
            </h2>
            <button className={primaryButtonClass} onClick={() => openSection("Invitations")}>
              Invite staff
            </button>
          </div>
          <nav className="mt-1" aria-label="Staff sections">
            <button
              type="button"
              aria-expanded={toolsOpen}
              aria-controls="staff-tools"
              className="py-2 text-sm font-bold text-sky-800"
              onClick={() => setToolsOpen(!toolsOpen)}
            >
              More staff tools
            </button>
            <div id="staff-tools" hidden={!toolsOpen}>
              <div className="mt-2 flex flex-wrap gap-2">
                <button className={secondaryButtonClass} onClick={() => openSection("Departments")}>
                  Departments
                </button>
                <button className={secondaryButtonClass} onClick={() => openSection("Roles & permissions")}>
                  Roles &amp; permissions
                </button>
                <Link href="/admin/audit" className={secondaryButtonClass}>
                  Activity history
                </Link>
              </div>
            </div>
          </nav>
          <div className="my-4 flex flex-wrap items-center gap-2">
            <label className="relative min-w-0 grow basis-52">
              <Search
                size={16}
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-500"
              />
              <input
                className={inputClass + " pl-9"}
                aria-label="Search staff"
                placeholder="Search by name, ID or department"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
              />
            </label>
            <button
              type="button"
              aria-expanded={filtersOpen}
              aria-controls="staff-filters"
              className={secondaryButtonClass}
              onClick={() => setFiltersOpen(!filtersOpen)}
            >
              <ListFilter size={16} aria-hidden /> Filters{filterCount ? ` (${filterCount})` : ""}
            </button>
          </div>
          <div id="staff-filters" hidden={!filtersOpen}>
            <div className="mb-4 grid gap-2 sm:grid-cols-3">
              <select
                className={inputClass}
                aria-label="Filter by role"
                value={role}
                onChange={(e) => {
                  setRole(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">All roles</option>
                {Object.entries(names).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
              <select
                className={inputClass}
                aria-label="Filter by department"
                value={dept}
                onChange={(e) => {
                  setDept(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">All departments</option>
                {deptOptions}
              </select>
              <select
                className={inputClass}
                aria-label="Filter by status"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">All statuses</option>
                {["Active", "Pending", "Suspended"].map((s) => (
                  <option key={s} value={s.toLowerCase()}>
                    {s} ({rows.filter((r) => r.status === s.toLowerCase()).length})
                  </option>
                ))}
              </select>
            </div>
            {filterCount > 0 && (
              <button
                type="button"
                className="mb-3 text-sm font-bold text-sky-800 underline"
                onClick={() => {
                  setRole("");
                  setDept("");
                  setStatus("");
                  setPage(0);
                }}
              >
                Clear filters
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100">
            {filtered.slice(activePage * 10, activePage * 10 + 10).map((r) => (
              <div key={r.id} className="grid items-center gap-2 py-4 sm:grid-cols-[1.2fr_1fr_auto]">
                <div className="min-w-0">
                  <strong className="block break-words">{r.name}</strong>
                  {r.employee?.staffNumber && <small>{r.employee.staffNumber}</small>}
                </div>
                <div className="text-sm">
                  {[
                    ...r.roles.map((k) => names[k]),
                    ...(!r.roles.length && r.employee ? [names[r.employee.role]] : []),
                  ].join(", ") || "Awaiting approval"}
                  <small className="block">{departmentName(r.employee?.departmentId)}</small>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <AccountStatus value={r.status} />
                  <button
                    aria-label={"Manage " + r.name}
                    className={secondaryButtonClass}
                    onClick={() => {
                      setSelected(r.id);
                      setAccess(false);
                    }}
                  >
                    Manage
                  </button>
                </div>
              </div>
            ))}
          </div>
          {!filtered.length && <p>No matching staff.</p>}
          {lastPage > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                {filtered.length} matching · Page {activePage + 1} of {lastPage + 1}
              </span>
              <div className="flex gap-2">
                <button
                  className={secondaryButtonClass}
                  disabled={!activePage}
                  onClick={() => setPage(activePage - 1)}
                >
                  Previous
                </button>
                <button
                  className={secondaryButtonClass}
                  disabled={activePage === lastPage}
                  onClick={() => setPage(activePage + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
      )}
      {tab === "Departments" && (
        <section className={panel}>
          <div className="flex flex-wrap justify-between">
            <h2 className="font-extrabold">Departments</h2>
            <Link href="/admin/departments" className="underline">
              Manage departments
            </Link>
          </div>
          {departments.map((d) => (
            <button
              className="block w-full border-b py-3 text-left"
              key={d.id}
              onClick={() => showDept(d.id)}
            >
              {d.name} · {rows.filter((r) => r.employee?.departmentId === d.id).length} assigned
              <small className="block text-slate-600">
                Head ·{" "}
                {rows
                  .filter(
                    (r) =>
                      r.status === "active" &&
                      !r.roles.length &&
                      r.employee?.departmentId === d.id &&
                      r.employee.role === "hod",
                  )
                  .map((r) => r.name)
                  .join(", ") || "Unassigned"}
              </small>
            </button>
          ))}
        </section>
      )}
      {tab === "Departments" && <ProgramAssignments data={data} />}
      {tab === "Roles & permissions" && (
        <section className={panel}>
          <h2 className="font-extrabold">What each role can do</h2>
          {Object.entries(descriptions).map(([k, v]) => (
            <p key={k} className="border-b border-slate-100 py-3 text-sm">
              <strong>{names[k as keyof typeof descriptions]}</strong> · {v}
            </p>
          ))}
          <p className="mt-4 text-sm">
            Existing website editing, publishing and admissions permissions are managed under each account.
          </p>
        </section>
      )}
      {tab === "Invitations" && <Invitations data={data} issued={issued} setIssued={setIssued}
        addedEmployee={addedEmployee} setAddedEmployee={setAddedEmployee} />}
      {selectedRow && tab === "Staff directory" && (
        <section key={selectedRow.id} className={panel}>
          <div className="flex justify-between">
            <h2 className="text-xl font-extrabold">{selectedRow.name}</h2>
          </div>
          <p className="my-3 break-all">{selectedRow.email}</p>
          {selectedRow.userId && (
            <p className="mb-3 text-sm text-slate-600">
              Last sign-in ·{" "}
              {details === undefined
                ? "Loading…"
                : typeof details?.lastLoginAt === "number"
                  ? new Date(details.lastLoginAt).toLocaleDateString()
                  : "No sign-in recorded"}
            </p>
          )}
          {selectedRow.employee && <Assignment row={selectedRow.employee} departments={departments} />}
          {selectedRow.userId && (
            <button className={secondaryButtonClass} onClick={() => setAccess(true)}>
              Edit account access and status
            </button>
          )}
          {!selectedRow.employee && (
            <button className={secondaryButtonClass} onClick={() => setTab("Invitations")}>
              Verify and invite staff member
            </button>
          )}
          {access && selectedRow.userId && (
            <UserEditor
              key={selectedRow.userId}
              user={{
                _id: selectedRow.userId,
                name: selectedRow.name,
                email: selectedRow.email,
                roles: selectedRow.roles,
                status: selectedRow.status,
                hasEmployeeRecord: !!selectedRow.employee,
              }}
              onClose={() => setAccess(false)}
              onFeedback={(f) => setFeedback(f.text)}
            />
          )}
        </section>
      )}
    </div>
  );
}

function Assignment({
  row,
  departments,
}: {
  row: NonNullable<Row["employee"]>;
  departments: Directory["departments"];
}) {
  const assign = useAction(api.staffPermissions.assign);
  const [message, setMessage] = useState("");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const role = f.get("role") as Role;
      const departmentId = f.get("department") as Id<"departments">;
      const changed = role !== row.role || departmentId !== row.departmentId;
      const cancelInvitation = changed && (row.expiresAt ?? 0) > Date.now();
      if (cancelInvitation && !window.confirm("Saving this change cancels the current invitation. You’ll need to send a new code. Save anyway?")) {
        setMessage("Change cancelled. The invitation is still valid.");
        return;
      }
      await assign({
        id: row.id,
        role,
        departmentId,
        ...(cancelInvitation ? { cancelInvitationExpiringAt: row.expiresAt } : {}),
      });
      setMessage(cancelInvitation ? "Assignment saved. Create and share a new invitation code." : "Assignment saved.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save.");
    }
  }
  return (
    <form onSubmit={save} className="mb-4 grid gap-3 sm:grid-cols-2">
      <label className={field}>
        School role
        <select className={inputClass} name="role" defaultValue={row.role}>
          {options}
        </select>
      </label>
      <label className={field}>
        Department
        <select className={inputClass} name="department" defaultValue={row.departmentId}>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <button className={primaryButtonClass}>Save assignment</button>
      <p role="status">{message}</p>
    </form>
  );
}

function ShareInvitation({ email, code }: { email: string; code: string }) {
  const [feedback, setFeedback] = useState("");
  const [manual, setManual] = useState("");
  async function copy() {
    const url = new URL("/admin/my-work", window.location.origin).href;
    const invitation = `Sign in as ${email} and open ${url}\n\nSchool invitation code: ${code}\n\nPaste the code and select Accept invitation.`;
    try {
      await navigator.clipboard.writeText(invitation);
      setManual("");
      setFeedback("Copied. Send it privately to " + email + ".");
    } catch {
      setManual(invitation);
      setFeedback("Select and copy the invitation below, then send it privately.");
    }
  }
  return (
    <div className="space-y-2 rounded-xl bg-slate-50 p-3">
      <p className="text-sm">Share the workspace link and code with this staff member.</p>
      <button type="button" className={secondaryButtonClass} onClick={copy}>
        Copy invitation
      </button>
      <details className="text-sm">
        <summary className="cursor-pointer">View invitation code</summary>
        <code className="block py-2 break-all">{code}</code>
      </details>
      <p role="status" className="text-sm break-words">
        {feedback}
      </p>
      {manual && (
        <textarea
          aria-label="Invitation to copy"
          readOnly
          value={manual}
          onFocus={(e) => e.currentTarget.select()}
          className={inputClass}
          rows={5}
        />
      )}
    </div>
  );
}

function Invitations({
  data,
  issued,
  setIssued,
  addedEmployee,
  setAddedEmployee,
}: {
  data: Directory;
  issued: IssuedCode;
  setIssued: (value: IssuedCode) => void;
  addedEmployee: Id<"employees"> | null;
  setAddedEmployee: (id: Id<"employees"> | null) => void;
}) {
  const create = useAction(api.staffPermissions.createEmployee),
    invite = useAction(api.staffPermissions.invitation);

  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const waiting = data.rows.filter((r) => r.employee && !r.userId);
  const added = waiting.find((r) => r.employee?.id === addedEmployee);
  const [showWaiting, setShowWaiting] = useState(!!issued || !!addedEmployee);
  const [schoolRole, setSchoolRole] = useState<Role>("staff");
  async function register(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget,
      f = new FormData(form);
    setBusy(true);
    try {
      const id = await create({
        name: String(f.get("name")),
        designation: String(f.get("job") || "").trim() || names[schoolRole],
        email: String(f.get("email")),
        staffNumber: String(f.get("number") || ""),
        role: schoolRole,
        departmentId: f.get("department") as Id<"departments">,
      });
      form.reset();
      setSchoolRole("staff");
      setAddedEmployee(id);
      setShowWaiting(true);
      setMessage("");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not verify this staff member.");
    } finally {
      setBusy(false);
    }
  }
  async function issue(id: Id<"employees">, revoke: boolean) {
    if (busy) return;
    setBusy(true);
    setIssued(null);
    setMessage("");
    try {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("");
      const digest = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code))),
        (n) => n.toString(16).padStart(2, "0"),
      ).join("");
      await invite({ id, digest: revoke ? null : digest });
      if (revoke) setMessage("Invitation cancelled.");
      else setIssued({ id, code });
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not update invitation.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={panel}>
      <h2 className="text-xl font-extrabold">{added ? "Invite " + added.name : "Add a staff member"}</h2>
      {added ? (
        <button
          type="button"
          className={secondaryButtonClass + " my-3"}
          disabled={busy}
          onClick={() => {
            setAddedEmployee(null);
            setMessage("");
            setShowWaiting(false);
          }}
        >
          Add another staff member
        </button>
      ) : (
        <form className="my-4 grid gap-3 sm:grid-cols-2" onSubmit={register}>
          <label className={field}>
            Full name
            <input className={inputClass} name="name" maxLength={120} required />
          </label>
          <label className={field}>
            Email used to sign in
            <input className={inputClass} name="email" type="email" autoCapitalize="none" required />
          </label>
          <div>
            <label className={field} htmlFor="invite-role">
              Role
            </label>
            <select
              id="invite-role"
              className={inputClass}
              name="role"
              value={schoolRole}
              aria-describedby="invite-role-help"
              onChange={(e) => setSchoolRole(e.target.value as Role)}
            >
              {options}
            </select>
            <p id="invite-role-help" className="mt-1 text-sm text-slate-600">
              {descriptions[schoolRole]}
            </p>
          </div>
          <label className={field}>
            Department
            <select className={inputClass} name="department" required defaultValue="">
              <option value="">Choose department</option>
              {data.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <details className="sm:col-span-2">
            <summary className="cursor-pointer py-2 text-sm font-bold">
              Job title and staff ID (optional)
            </summary>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={field}>
                Job title
                <input className={inputClass} name="job" maxLength={100} placeholder={names[schoolRole]} />
              </label>
              <label className={field}>
                Staff ID
                <input className={inputClass} name="number" maxLength={60} />
              </label>
            </div>
          </details>
          <label className="flex items-start gap-2 sm:col-span-2">
            <input type="checkbox" required className="mt-1 size-4 shrink-0" />I checked these details against
            school records.
          </label>
          <button disabled={busy} className={primaryButtonClass}>
            {busy ? "Please wait…" : "Add staff member"}
          </button>
        </form>
      )}
      <p role="status">{message}</p>
      <button
        type="button"
        aria-expanded={showWaiting}
        aria-controls="waiting-employees"
        onClick={() => setShowWaiting(!showWaiting)}
        className={secondaryButtonClass}
      >
        Waiting to join ({waiting.length})
      </button>
      <div id="waiting-employees" hidden={!showWaiting}>
        {waiting.length === 0 ? (
          <p className="mt-2 text-sm">No staff members are waiting to join.</p>
        ) : (
          <>
            <p className="my-2 text-sm">Codes last seven days. Replacing a code cancels the old one.</p>
            {(added ? [added, ...waiting.filter((r) => r !== added)] : waiting).map((r) => (
              <div key={r.id} className="space-y-2 border-t py-3">
                <strong>{r.name}</strong>
                <p className="text-sm">{r.email}</p>
                <button
                  className={secondaryButtonClass}
                  disabled={busy}
                  onClick={() => issue(r.employee!.id, false)}
                >
                  {r.employee?.expiresAt ? "Replace code" : "Create code"}
                </button>
                {r.employee?.expiresAt && (
                  <button
                    disabled={busy}
                    className={secondaryButtonClass}
                    onClick={() => issue(r.employee!.id, true)}
                  >
                    Cancel invitation
                  </button>
                )}
                {issued?.id === r.employee?.id && issued && (
                  <ShareInvitation key={issued.code} email={r.email} code={issued.code} />
                )}
              </div>
            ))}
          </>
        )}
      </div>
    </section>
  );
}

function ProgramAssignments({ data }: { data: Directory }) {
  const assign = useAction(api.staffPermissions.assignProgram);
  const [message, setMessage] = useState("");
  return (
    <section className={panel}>
      <h2 className="font-extrabold">Programme responsibilities</h2>
      <p className="my-3 text-sm">Choose which department may update each programme summary.</p>
      {data.programs.map((p) => (
        <form
          key={p.id}
          className="mb-3 flex flex-wrap items-end gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const value = new FormData(e.currentTarget).get("department");
            try {
              await assign({ id: p.id, departmentId: (value as Id<"departments">) || null });
              setMessage("Programme assignment saved.");
            } catch (err) {
              setMessage(err instanceof Error ? err.message : "Could not save.");
            }
          }}
        >
          <label className={field}>
            {p.name}
            <select name="department" className={inputClass} defaultValue={p.departmentId ?? ""}>
              <option value="">Unassigned</option>
              {data.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <button className={secondaryButtonClass}>Save assignment</button>
        </form>
      ))}
      <p role="status">{message}</p>
    </section>
  );
}
