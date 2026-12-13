import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { getFunctionName } from "convex/server";
import { SettingsManager } from "@/components/admin/settings-manager";

const status = vi.hoisted(() => vi.fn());
const secondStatus = vi.hoisted(() => vi.fn());
const save = vi.hoisted(() => vi.fn());
vi.mock("@/components/admin/admin-gate", () => ({
  AdminFeatureGate: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({ isLoaded: false }),
  useClerk: () => ({}),
}));
vi.mock("convex/react", () => ({
  useAction: () => vi.fn(),
  useMutation: () => save,
  useQuery: (query: Parameters<typeof getFunctionName>[0], args?: { secondary?: true }) => {
    switch (getFunctionName(query)) {
      case "admin:getSecurityInbox": return args?.secondary ? (secondStatus() ? "second@example.test" : "") : "alerts@example.test";
      case "admin:securityMailStatus": return args?.secondary ? secondStatus() ?? { connected: true, verified: false } : status();
      default: return undefined;
    }
  },
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  status.mockReset();
  secondStatus.mockReset();
  save.mockReset();
});

it("does not report that alerts are on when a verified inbox has no sender connection", () => {
  status.mockReturnValue({ verified: true, connected: false, awaiting: false, expiresAt: null });
  render(<SettingsManager />);
  expect(screen.getByText(/Staff access alerts are off/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Send test email" })).toBeDisabled();
});

it("removes the verification field at expiry without waiting for a database change", () => {
  vi.useFakeTimers();
  status.mockReturnValue({ verified: false, connected: true, awaiting: true, expiresAt: Date.now() + 900000 });
  render(<SettingsManager />);
  expect(screen.getByLabelText("Email confirmation code")).toBeVisible();
  act(() => vi.advanceTimersByTime(900000));
  expect(screen.queryByLabelText("Email confirmation code")).toBeNull();
  expect(screen.getByText(/This code expired/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Send test email" })).toBeEnabled();
});

it("saves the second address independently without replacing the primary inbox", async () => {
  status.mockReturnValue({ verified: true, connected: true, awaiting: false, expiresAt: null });
  render(<SettingsManager />);
  expect(screen.getByRole("button", { name: "Test second inbox" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText(/Second security email/), { target: { value: "second@example.test" } });
  fireEvent.click(screen.getByRole("button", { name: "Save second contact" }));
  expect(await screen.findByText("Security contact saved.")).toBeVisible();
  expect(save).toHaveBeenCalledWith({ secondary: true, email: "second@example.test" });
  expect(screen.getByLabelText(/School security email/)).toHaveValue("alerts@example.test");
});

it.each(["Enter", "click"])("confirms the second inbox by %s after a formatted paste", async method => {
  status.mockReturnValue({ verified: true, connected: true });
  secondStatus.mockReturnValue({ verified: false, connected: true, awaiting: true, expiresAt: Date.now() + 900000 });
  save.mockResolvedValue(true);
  render(<SettingsManager />);
  const input = screen.getByLabelText("Second inbox confirmation code");
  fireEvent.change(input, { target: { value: " 0123 ABCD 4567 " } });
  if (method === "Enter") fireEvent.keyDown(input, { key: "Enter" });
  else fireEvent.click(screen.getByRole("button", { name: "Confirm second inbox" }));
  expect(save).toHaveBeenCalledWith({ secondary: true, code: "0123abcd4567" });
  expect(await screen.findByText("Security inbox confirmed.")).toBeVisible();
});

it("explains an invalid second code without sending a request", () => {
  status.mockReturnValue({ verified: true, connected: true });
  secondStatus.mockReturnValue({ verified: false, connected: true, awaiting: true, expiresAt: Date.now() + 900000 });
  render(<SettingsManager />);
  fireEvent.change(screen.getByLabelText("Second inbox confirmation code"), { target: { value: "xyz" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm second inbox" }));
  expect(screen.getByText(/Enter all 12 characters/)).toBeVisible();
  expect(save).not.toHaveBeenCalled();
});
