"use client";
import Link from "next/link";
import { useSyncExternalStore, useEffect, useState, type FormEvent } from "react";

const field = "mt-2 block w-full rounded-xl border border-slate-300 px-4 py-3 text-base";
const subscribe = () => () => {};
export function StudentRecovery({ enabled }: { enabled: boolean }) {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  if (!hydrated)
    return (
      <p className="p-8" role="status">
        Loading student account help…
      </p>
    );
  return <AccountForm enabled={enabled} />;
}
function AccountForm({ enabled }: { enabled: boolean }) {
  const [link, setLink] = useState(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const mode = params.has("verify") ? "verify" : params.has("reset") ? "reset" : "request";
    return { mode, token: params.get(mode) ?? "" };
  });
  const { mode, token } = link;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => {
    // Keep the link secret out of subsequent navigation and browser history.
    if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !enabled || done) return;
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const { authClient } = await import("@/lib/auth/student-client");
      if (mode === "request") {
        const result = await authClient.requestPasswordReset({ email: String(data.get("email")).trim() });
        if (result.error) throw Error();
        setMessage(
          "If this address has a student account, check your inbox for a reset link. It expires in 15 minutes.",
        );
      } else if (mode === "verify") {
        const result = await authClient.verifyEmail({ query: { token } });
        if (result.error) throw Error();
        setMessage("Your email is verified. You can sign in now.");
      } else {
        const password = String(data.get("password"));
        if (password !== data.get("confirm")) {
          setMessage("The passwords do not match.");
          return;
        }
        const result = await authClient.resetPassword({ newPassword: password, token });
        if (result.error) throw Error();
        setMessage("Password changed. Sign in with your new password.");
      }
      setLink({ mode, token: "" });
      setDone(true);
    } catch {
      setMessage(
        mode === "request"
          ? "Please wait a few minutes and try again."
          : "This link may have expired. Request another link or contact the school.",
      );
    } finally {
      setBusy(false);
    }
  }
  const title =
    mode === "request"
      ? "Forgot your password?"
      : mode === "reset"
        ? "Choose a new password"
        : "Verify your email";
  return (
    <section className="mx-auto max-w-lg px-5 py-16 text-slate-800">
      <p className="text-xs font-bold tracking-widest text-[#2e3192] uppercase">Student account</p>
      <h1 className="my-5 text-3xl font-bold">{title}</h1>
      {!enabled ? (
        <p>Student email is not connected yet. Contact the school for help with your account.</p>
      ) : (
        !done && (
          <form className="space-y-4" onSubmit={submit}>
            {mode === "request" && (
              <label className="block">
                Email address
                <input type="email" autoComplete="email" name="email" className={field} required />
              </label>
            )}
            {mode === "reset" && (
              <>
                {["password", "confirm"].map((name, i) => (
                  <label key={name} className="block">
                    {i ? "Confirm password" : "New password (at least 10 characters)"}
                    <input
                      name={name}
                      type="password"
                      autoComplete="new-password"
                      className={field}
                      required
                      minLength={10}
                      maxLength={128}
                    />
                  </label>
                ))}
              </>
            )}
            <button className="rounded-xl bg-[#2e3192] px-5 py-3 font-bold text-white" disabled={busy}>
              {busy
                ? "Please wait…"
                : mode === "request"
                  ? "Send reset link"
                  : mode === "verify"
                    ? "Verify email"
                    : "Save password"}
            </button>
          </form>
        )
      )}
      {message && (
        <p role="status" className="my-4">
          {message}
        </p>
      )}
      <div className="mt-6 flex gap-5 font-bold text-[#2e3192]">
        <Link href="/student/login">Student login</Link>
        <Link href="/contact">Contact the school</Link>
      </div>
    </section>
  );
}
