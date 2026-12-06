import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ConvexError } from "convex/values";
import { getFunctionName } from "convex/server";
import { EmployeeWorkspace } from "@/components/admin/employee-workspace";
vi.mock("@/app/admin/staff-email-proof", () => ({ verifiedStaffEmail: async () => undefined }));

const fake = vi.hoisted(() => ({
  joined: false,
  accept: vi.fn(),
  openProfile: vi.fn(),
}));
vi.mock("convex/react", () => ({
  useQuery: (ref: Parameters<typeof getFunctionName>[0]) =>
    getFunctionName(ref) === "users:current"
      ? {
          email: "demo@example.test",
          status: fake.joined ? "active" : "pending",
          employeeRole: fake.joined ? "staff" : null,
        }
      : { name: "Demo", designation: "Teacher", department: "Science", phone: "", programs: [] },
  useAction: () => fake.accept,
}));
vi.mock("@clerk/nextjs", () => ({
  useClerk: () => ({ openUserProfile: fake.openProfile }),
  useUser: () => ({ user: { imageUrl: "https://example.test/photo.png" } }),
}));
afterEach(() => {
  cleanup();
  fake.joined = false;
  vi.resetAllMocks();
});

it("shows the current email and explains how to correct an incomplete or rejected code", async () => {
  fake.accept.mockRejectedValue(new ConvexError("This invitation is unavailable."));
  render(<EmployeeWorkspace />);
  expect(screen.getByText("demo@example.test")).toBeVisible();
  const input = screen.getByLabelText("School invitation code");
  const submit = screen.getByRole("button", { name: "Accept invitation" });
  fireEvent.change(input, { target: { value: "partial" } });
  fireEvent.click(submit);
  expect(fake.accept).not.toHaveBeenCalled();
  expect(input).toHaveFocus();
  fireEvent.change(input, { target: { value: "a".repeat(64) } });
  fireEvent.click(submit);
  expect(await screen.findByText(/Check that you used the invited email/)).toBeVisible();
  expect(submit).toBeEnabled();
});

it("keeps submission disabled while waiting for the joined workspace", async () => {
  fake.accept.mockResolvedValue(null);
  render(<EmployeeWorkspace />);
  fireEvent.change(screen.getByLabelText("School invitation code"), { target: { value: "b".repeat(64) } });
  fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));
  expect(await screen.findByRole("button", { name: "Invitation accepted" })).toBeDisabled();
  expect(fake.accept).toHaveBeenCalledTimes(1);
});

it("shows the account photo and opens its editor independently of saving a phone number", () => {
  fake.joined = true;
  render(<EmployeeWorkspace />);
  expect(screen.getByAltText("Current staff account photo")).toHaveAttribute(
    "src",
    "https://example.test/photo.png",
  );
  fireEvent.click(screen.getByRole("button", { name: "Change my account photo" }));
  expect(fake.openProfile).toHaveBeenCalledOnce();
  expect(fake.accept).not.toHaveBeenCalled();
});
