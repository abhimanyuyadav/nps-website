import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { StaffDirectory } from "@/components/admin/staff-directory";

const sample = vi.hoisted(() => ({
  _id: "staff-directory",
  programs: [],
  departments: [
    { id: "science", name: "Science" },
    { id: "english", name: "English" },
  ],
  rows: [
    {
      id: "principal",
      userId: "principal",
      name: "Sample Principal",
      email: "principal@example.test",
      status: "active",
      roles: ["admin"],
      employee: null,
    },
    {
      id: "teacher",
      userId: "teacher",
      name: "Sample Teacher",
      email: "teacher@example.test",
      status: "active",
      roles: [],
      employee: {
        id: "e1",
        role: "teacher",
        departmentId: "science",
        designation: "Teacher",
        staffNumber: "TEST-12",
        verified: true,
      },
    },
    {
      id: "pending",
      userId: null,
      name: "Sample Coordinator",
      email: "invite@example.test",
      status: "pending",
      roles: [],
      employee: {
        id: "e2",
        role: "coordinator",
        departmentId: "english",
        designation: "Coordinator",
        verified: true,
      },
    },
  ],
}));
vi.mock("@/components/admin/use-record-access", () => ({ useRecordDetail: () => sample }));
const action = vi.hoisted(() => vi.fn());
vi.mock("convex/react", () => ({ useAction: () => action, useMutation: () => vi.fn() }));
afterEach(cleanup);

describe("Staff directory", () => {
  it("uses the chosen role as the default job title and opens the next invitation step", async () => {
    action.mockResolvedValueOnce("e2");
    render(<StaffDirectory />);
    fireEvent.click(screen.getByRole("button", { name: "Invite staff" }));
    expect(screen.getByLabelText("Job title")).not.toBeRequired();
    expect(screen.getByLabelText("Staff ID")).not.toBeRequired();
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Sample Coordinator" } });
    fireEvent.change(screen.getByLabelText("Email used to sign in"), { target: { value: "invite@example.test" } });
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "coordinator" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Department" }), { target: { value: "english" } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Add staff member" }));
    expect(await screen.findByRole("button", { name: "Create code" })).toBeVisible();
    expect(action).toHaveBeenCalledWith(expect.objectContaining({ designation: "Coordinator", role: "coordinator" }));
    fireEvent.click(screen.getByRole("button", { name: "Add another staff member" }));
    expect(screen.getByLabelText("Role")).toHaveValue("staff");
  });
  it("filters by department, status, role and employee ID", () => {
    render(<StaffDirectory />);
    fireEvent.change(screen.getByRole("textbox", { name: "Search staff" }), { target: { value: "TEST-12" } });
    expect(screen.getByRole("button", { name: "Manage Sample Teacher" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Manage Sample Principal" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.change(screen.getByLabelText("Filter by department"), { target: { value: "english" } });
    expect(screen.getByText("No matching staff.")).toBeVisible();
    fireEvent.change(screen.getByRole("textbox", { name: "Search staff" }), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Filter by status"), { target: { value: "pending" } });
    fireEvent.change(screen.getByLabelText("Filter by role"), { target: { value: "coordinator" } });
    expect(screen.getByRole("button", { name: "Manage Sample Coordinator" })).toBeVisible();
  });
  it("opens invitation management and requires the employee verification checkbox", () => {
    render(<StaffDirectory />);
    fireEvent.click(screen.getByRole("button", { name: "Invite staff" }));
    expect(screen.getByRole("checkbox")).toBeRequired();
    fireEvent.click(screen.getByRole("button", { name: /Waiting to join/ }));
    expect(screen.getByRole("button", { name: "Create code" })).toBeVisible();
  });
  it("shows the five role explanations and department navigation", () => {
    render(<StaffDirectory />);
    fireEvent.click(screen.getByRole("button", { name: "More staff tools" }));
    expect(screen.getByRole("link", { name: "Activity history" })).toHaveAttribute("href", "/admin/audit");
    fireEvent.click(screen.getByRole("button", { name: "Roles & permissions" }));
    for (const role of ["Super Admin", "Head of Department", "Coordinator", "Teacher", "General Staff"])
      expect(screen.getByText(role, { exact: true })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Back to staff list" }));
    fireEvent.click(screen.getByRole("button", { name: "More staff tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Departments" }));
    fireEvent.click(screen.getByRole("button", { name: /Science.*assigned/ }));
    expect(screen.getByLabelText("Filter by department")).toHaveValue("science");
    expect(screen.getByRole("button", { name: "Filters (1)" })).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByRole("button", { name: "Manage Sample Principal" })).toBeVisible();
  });
  it("opens one staff record at a time and keeps the search when returning", () => {
    render(<StaffDirectory />);
    expect(screen.queryByRole("combobox", { name: "Filter by status" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    fireEvent.change(screen.getByRole("textbox", { name: "Search staff" }), { target: { value: "Teacher" } });
    fireEvent.click(screen.getByRole("button", { name: "Manage Sample Teacher" }));
    expect(screen.queryByRole("textbox", { name: "Search staff" })).toBeNull();
    expect(screen.getByRole("button", { name: "Edit account access and status" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Back to staff list" }));
    expect(screen.getByRole("textbox", { name: "Search staff" })).toHaveValue("Teacher");
  });
  it.each([true, false])(
    "shares the workspace and single-use code when clipboard access is %s",
    async (allowed) => {
      const writeText = vi.fn(async (value: string) => {
        if (!allowed || !value) throw new Error("Clipboard unavailable");
      });
      vi.stubGlobal("navigator", Object.create(navigator, { clipboard: { value: { writeText } } }));
      try {
        render(<StaffDirectory />);
        fireEvent.click(screen.getByRole("button", { name: "Invite staff" }));
        fireEvent.click(screen.getByRole("button", { name: /Waiting to join/ }));
        fireEvent.click(screen.getByRole("button", { name: "Create code" }));
        fireEvent.click(await screen.findByRole("button", { name: "Copy invitation" }));
        const [text] = writeText.mock.calls[0];
        expect(text).toContain("Sign in as invite@example.test");
        expect(text).toMatch(/\/admin\/my-work\n\nSchool invitation code: [0-9a-f]{64}\n/);
        if (allowed) expect(await screen.findByText(/Copied\. Send it privately/)).toBeVisible();
        else expect(await screen.findByRole("textbox", { name: "Invitation to copy" })).toHaveValue(text);
      } finally {
        vi.unstubAllGlobals();
      }
    },
  );
});
