"use client";
import { useClerk } from "@clerk/nextjs";
import { useAction, useQuery } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "@/convex/_generated/api";
import { Feedback, inputClass, primaryButtonClass, secondaryButtonClass, LoadingPanel } from "./ui";

export function EmployeeWorkspace() {
  const user = useQuery(api.users.current, {});
  if (user === undefined) return <LoadingPanel label="Checking staff access" />;
  return user?.employeeRole && user.status === "active" ? <MyDetails /> : <Join />;
}
function Join() {
  const accept = useAction(api.staffPermissions.accept);
  const [message, setMessage] = useState("");
  async function join(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await accept({ code: String(new FormData(e.currentTarget).get("code") ?? "").trim() });
      setMessage("Invitation accepted.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not accept this invitation.");
    }
  }
  return (
    <form onSubmit={join} className="max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="font-bold">Join with an invitation</h2>
      <label className="block">
        School invitation code
        <input required autoComplete="off" name="code" className={inputClass} />
      </label>
      <button className={primaryButtonClass}>Accept invitation</button>
      <p role="status">{message}</p>
    </form>
  );
}
function MyDetails() {
  const details = useQuery(api.staffPermissions.workspace, {});
  const saveProgram = useAction(api.staffPermissions.saveProgram);
  const phone = useAction(api.staffPermissions.savePhone);
  const department = useAction(api.staffPermissions.saveDepartment);
  const clerk = useClerk();
  const [message, setMessage] = useState("");
  async function save(e: FormEvent<HTMLFormElement>, kind: "profile" | "department") {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    try {
      if (kind === "profile") await phone({ phone: String(data.get("phone") ?? "") });
      else
        await department({
          ...(data.has("description") ? { description: String(data.get("description")) } : {}),
          activities: String(data.get("activities") ?? "")
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
        });
      setMessage("Saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save.");
    }
  }
  if (!details) return <LoadingPanel label="Loading your workspace" />;
  const panel = "space-y-4 rounded-2xl border border-slate-200 bg-white p-5";
  return (
    <div className="grid max-w-4xl gap-5">
      <form className={panel} onSubmit={(e) => save(e, "profile")}>
        <h2 className="text-xl font-extrabold">{details.name}</h2>
        <p>
          {details.designation} · {details.department}
        </p>
        <label className="block">
          My phone number
          <input name="phone" type="tel" className={inputClass} defaultValue={details.phone} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button className={primaryButtonClass}>Save phone number</button>
          <button type="button" className={secondaryButtonClass} onClick={() => clerk.openUserProfile()}>
            Change my account photo
          </button>
        </div>
      </form>
      {details.activities && (
        <form key={details.department} className={panel} onSubmit={(e) => save(e, "department")}>
          <h2 className="text-xl font-extrabold">My department</h2>
          {details.role === "hod" && (
            <label className="block">
              About this department
              <textarea className={inputClass} name="description" defaultValue={details.description} />
            </label>
          )}
          <label className="block">
            Activities, one per line
            <textarea name="activities" className={inputClass} defaultValue={details.activities.join("\n")} />
          </label>
          <button className={primaryButtonClass}>Save department changes</button>
          {details.role === "hod" && (
            <p>
              Teachers in this department ({details.teachers.length}):{" "}
              {details.teachers.join(", ") || "None listed"}
            </p>
          )}
        </form>
      )}
      {details.programs.map((p) => (
        <form
          key={p.id}
          className={panel}
          onSubmit={async (e) => {
            e.preventDefault();
            const summary = String(new FormData(e.currentTarget).get("summary") ?? "");
            try {
              await saveProgram({ id: p.id, summary });
              setMessage("Programme saved.");
            } catch (err) {
              setMessage(err instanceof Error ? err.message : "Could not save.");
            }
          }}
        >
          <label className="block font-bold">
            {p.name} � Programme summary
            <textarea
              className={inputClass}
              name="summary"
              required
              maxLength={500}
              defaultValue={p.summary}
            />
          </label>
          <button className={primaryButtonClass}>Save programme summary</button>
        </form>
      ))}
      {message && (
        <div role="status">
          <Feedback>{message}</Feedback>
        </div>
      )}
    </div>
  );
}
