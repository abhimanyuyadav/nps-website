import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ConvexError } from "convex/values";
import { UserEditor } from "@/components/admin/user-editor";

const update = vi.hoisted(() => vi.fn());
vi.mock("convex/react", () => ({ useMutation: () => update }));
afterEach(() => {
  cleanup();
  update.mockReset();
});

const staff = { _id: "sample", roles: [], status: "active", hasEmployeeRecord: true };
const save = () => screen.getByRole("button", { name: "Save access" });
const confirm = () => screen.getByLabelText(/I confirm this staff member/);

it("requires fresh confirmation after changing the proposed access", async () => {
  const onClose = vi.fn();
  render(<UserEditor user={staff} onClose={onClose} onFeedback={vi.fn()} />);
  fireEvent.click(screen.getByLabelText("Super Admin"));
  expect(save()).toBeDisabled();
  fireEvent.click(confirm());
  expect(save()).toBeEnabled();
  fireEvent.click(screen.getByLabelText("editor"));
  expect(confirm()).not.toBeChecked();
  expect(save()).toBeDisabled();
  fireEvent.click(confirm());
  fireEvent.click(save());
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(update).toHaveBeenCalledWith({
    userId: "sample", expectedAccess: { roles: [], status: "active" },
    roles: ["admin", "editor"], status: "active", confirmWebsiteAccess: false, confirmAdminAccess: true,
  });
});

it("requires confirmation to restore a suspended administrator", () => {
  render(<UserEditor user={{ ...staff, roles: ["admin"], status: "suspended" }} onClose={vi.fn()} onFeedback={vi.fn()} />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "active" } });
  expect(confirm()).toBeRequired();
  expect(save()).toBeDisabled();
  fireEvent.click(confirm());
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "pending" } });
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "active" } });
  expect(save()).toBeDisabled();
});

it("keeps the original access snapshot across directory updates and shows a safe conflict message", async () => {
  const onClose = vi.fn();
  const props = { onClose, onFeedback: vi.fn() };
  const { rerender } = render(<UserEditor user={staff} {...props} />);
  fireEvent.click(screen.getByLabelText("editor"));
  fireEvent.click(screen.getByLabelText(/Switch this staff member/));
  rerender(<UserEditor user={{ ...staff, status: "suspended" }} {...props} />);
  update.mockRejectedValueOnce(new ConvexError("Reopen the editor."));
  fireEvent.click(save());
  expect(await screen.findByText("Reopen the editor.")).toBeVisible();
  expect(onClose).not.toHaveBeenCalled();
  expect(update).toHaveBeenCalledWith(expect.objectContaining({
    expectedAccess: { roles: [], status: "active" }, confirmWebsiteAccess: true, confirmAdminAccess: false,
  }));
});
