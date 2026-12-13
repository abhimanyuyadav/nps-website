import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { getFunctionName } from "convex/server";
import { SettingsManager } from "@/components/admin/settings-manager";

const status = vi.hoisted(() => vi.fn());
vi.mock("@/components/admin/admin-gate", () => ({
  AdminFeatureGate: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({ isLoaded: false }),
  useClerk: () => ({}),
}));
vi.mock("convex/react", () => ({
  useAction: () => vi.fn(),
  useMutation: () => vi.fn(),
  useQuery: (query: Parameters<typeof getFunctionName>[0]) => {
    switch (getFunctionName(query)) {
      case "admin:getSecurityInbox": return "alerts@example.test";
      case "admin:securityMailStatus": return status();
      default: return undefined;
    }
  },
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  status.mockReset();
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
