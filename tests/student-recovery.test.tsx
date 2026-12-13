import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { it, afterEach, expect, vi } from "vitest";
import { StudentRecovery } from "@/components/student/student-recovery";
const client = vi.hoisted(() => ({
  verifyEmail: vi.fn(),
  resetPassword: vi.fn(),
  requestPasswordReset: vi.fn(),
}));
vi.mock("@/lib/auth/student-client", () => ({ authClient: client }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  history.replaceState(null, "", "/");
});
it("shows the support route while sending is unavailable", () => {
  render(<StudentRecovery enabled={false} />);
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByRole("link", { name: "Contact the school" })).toHaveAttribute("href", "/contact");
});
it("consumes the fragment only after explicit confirmation", async () => {
  history.replaceState(null, "", "/student/account#verify=sample");
  client.verifyEmail.mockResolvedValue({ error: null });
  render(<StudentRecovery enabled />);
  expect(location.hash).toBe("");
  expect(client.verifyEmail).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Verify email" }));
  expect(await screen.findByRole("status")).toHaveTextContent("verified");
  expect(client.verifyEmail).toHaveBeenCalledWith({ query: { token: "sample" } });
});
it("requires matching passwords and keeps the reset token out of the address bar", async () => {
  history.replaceState(null, "", "/student/account#reset=sample");
  client.resetPassword.mockResolvedValue({ error: null });
  render(<StudentRecovery enabled />);
  expect(location.hash).toBe("");
  fireEvent.change(screen.getByLabelText(/New password/), { target: { value: "testpass-one" } });
  fireEvent.change(screen.getByLabelText(/Confirm password/), { target: { value: "testpass-two" } });
  fireEvent.click(screen.getByRole("button", { name: "Save password" }));
  expect(await screen.findByText("The passwords do not match.")).toBeVisible();
  expect(client.resetPassword).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText(/Confirm password/), { target: { value: "testpass-one" } });
  fireEvent.click(screen.getByRole("button", { name: "Save password" }));
  expect(await screen.findByText(/Password changed/)).toBeVisible();
  expect(client.resetPassword).toHaveBeenCalledWith({ newPassword: "testpass-one", token: "sample" });
});
