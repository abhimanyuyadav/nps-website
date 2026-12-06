"use client";
import { useClerk, useUser } from "@clerk/nextjs";
import Image from "next/image";
import { ConvexError } from "convex/values";
import { useAction, useQuery } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "@/convex/_generated/api";
import { verifiedStaffEmail } from "@/app/admin/staff-email-proof";
import { Feedback, inputClass, primaryButtonClass, secondaryButtonClass, LoadingPanel } from "./ui";

export function EmployeeWorkspace() {
  const user = useQuery(api.users.current, {});
  if (user === undefined) return <LoadingPanel label="Checking staff access" />;
  return user?.employeeRole && user.status === "active" ? <MyDetails /> : <Join email={user?.email} />;
}
function Join({ email }: { email?: string }) {
  const accept = useAction(api.staffPermissions.accept);
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"ready" | "joining" | "accepted">("ready");
  async function join(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state !== "ready") return;
    const input = e.currentTarget.elements.namedItem("code") as HTMLInputElement;
    const code = input.value.trim();
    if (!/^[a-f0-9]{64}$/.test(code)) {
      setMessage("Paste the full code from your staff invitation.");
      input.focus();
      return;
    }
    setMessage("");
    setState("joining");
    try {
      await accept({ code, emailProof: await verifiedStaffEmail() });
      setState("accepted");
      setMessage("Invitation accepted. Opening your workspace…");
    } catch (error) {
      setState("ready");
      const reason = error instanceof ConvexError && typeof error.data === "string" ? error.data : "";
      setMessage(
        reason === "This invitation is unavailable."
          ? "Check that you used the invited email and the latest code. Ask your school administrator for a new invitation if needed."
          : reason || "We couldn’t accept the invitation. Check your connection and try again.",
      );
    }
  }
  return (
    <form onSubmit={join} className="max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="text-xl font-extrabold">Join with an invitation</h2>
      {email && (
        <p className="text-sm break-words">
          Signed in as <strong>{email}</strong>
        </p>
      )}
      <p id="invite-help" className="text-sm text-slate-600">
        Use the email your school invited. Paste the code your administrator shared with you.
      </p>
      <label className="block font-bold">
        School invitation code
        <input
          required
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby="invite-help"
          name="code"
          className={inputClass}
        />
      </label>
      <button disabled={state !== "ready"} className={primaryButtonClass}>
        {state === "joining"
          ? "Joining…"
          : state === "accepted"
            ? "Invitation accepted"
            : "Accept invitation"}
      </button>
      <p role="status" className="text-sm">
        {message}
      </p>
    </form>
  );
}
function MyDetails() {
  const details = useQuery(api.staffPermissions.workspace, {});
  const saveProgram = useAction(api.staffPermissions.saveProgram);
  const phone = useAction(api.staffPermissions.savePhone);
  const department = useAction(api.staffPermissions.saveDepartment);
  const clerk = useClerk();
  const { user: account } = useUser();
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
      <section className={panel}>
        <h2 className="text-xl font-extrabold">{details.name}</h2>
        <p>{[details.designation, details.department].filter(Boolean).join(" · ")}</p>
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
          {account?.imageUrl && (
            <Image
              unoptimized
              src={account.imageUrl}
              width={48}
              height={48}
              alt="Current staff account photo"
              className="size-12 rounded-full object-cover"
            />
          )}
          <div>
            <h3 className="font-bold">My account photo</h3>
            <p className="text-sm text-slate-600">Open your profile and select your photo to change it.</p>
          </div>
          <button type="button" className={secondaryButtonClass} onClick={() => clerk.openUserProfile()}>
            Change my account photo
          </button>
        </div>
      </section>
      <form className={panel} onSubmit={(e) => save(e, "profile")}>
        <label className="block">
          My phone number
          <input name="phone" type="tel" className={inputClass} defaultValue={details.phone} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button className={primaryButtonClass}>Save phone number</button>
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
