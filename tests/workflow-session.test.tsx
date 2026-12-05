import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WorkflowSession } from "@/components/admin/workflow-provider";

const state = vi.hoisted(() => ({ authenticated: true, staff: null as unknown }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ userId: "staff" }) }));
vi.mock("convex/react", async (original) => ({
  ...(await original<typeof import("convex/react")>()),
  useConvexAuth: () => ({ isAuthenticated: state.authenticated, isLoading: false }),
  useQuery: () => state.staff,
}));
afterEach(cleanup);

const staff = { clerkUserId: "staff", status: "active", roles: ["admin"] };
it("opens records for an existing staff ID without an email claim and reacts to suspension", () => {
  state.authenticated = true;
  state.staff = staff;
  const page = render(<WorkflowSession>Records</WorkflowSession>);
  expect(screen.queryByText("Records")).not.toBeNull();
  state.staff = { ...staff, status: "suspended" };
  page.rerender(<WorkflowSession>Records</WorkflowSession>);
  expect(screen.queryByText("Records")).toBeNull();
});

it.each([undefined, null, { ...staff, roles: [] }, { ...staff, clerkUserId: "other" }, { ...staff, status: "pending" }])(
  "denies access without a matching active staff profile",
  (profile) => {
    state.authenticated = true;
    state.staff = profile;
    render(<WorkflowSession>Records</WorkflowSession>);
    expect(screen.queryByText("Records")).toBeNull();
  },
);

it("rejects a stale profile after sign-out", () => {
  state.authenticated = false;
  state.staff = staff;
  render(<WorkflowSession>Records</WorkflowSession>);
  expect(screen.queryByText("Records")).toBeNull();
});
