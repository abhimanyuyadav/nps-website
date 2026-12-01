import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { getFunctionName } from "convex/server";
import { afterEach, expect, it, vi } from "vitest";
import { SchoolFormsAdmin } from "@/components/admin/school-forms-admin";
import { formTemplates } from "@/lib/admin/school-form-templates";

const mock = vi.hoisted(() => ({ save: vi.fn(), remove: vi.fn(), rows: [] as object[], hasAnswers: false }));
vi.mock("convex/react", () => ({
  useMutation: (ref: Parameters<typeof getFunctionName>[0]) =>
    getFunctionName(ref) === "schoolForms:saveDraft" ? mock.save : mock.remove,
  useQuery: (ref: Parameters<typeof getFunctionName>[0]) =>
    getFunctionName(ref) === "schoolForms:hasResponses" ? mock.hasAnswers : undefined,
  usePaginatedQuery: () => ({ results: mock.rows, status: "Exhausted" }),
}));
vi.mock("@/components/admin/admin-gate", () => ({
  AdminFeatureGate: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/admin/use-record-access", () => ({
  useRecordPages: () => ({ results: [], status: "Exhausted" }),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mock.rows = [];
  mock.hasAnswers = false;
});
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name, exact: true }));
it("chooses a template, edits it, previews family fields, and publishes only on confirmation", async () => {
  mock.save.mockResolvedValue("example");
  render(<SchoolFormsAdmin />);
  click("Create form");
  click("School trip permission");
  expect(screen.getByLabelText("Form title")).toHaveValue("School trip permission");
  fireEvent.change(screen.getByLabelText("Form title"), { target: { value: "Museum trip" } });
  click("Preview");
  expect(screen.getByRole("heading", { name: "Museum trip" })).toBeInTheDocument();
  expect(screen.getByLabelText(/May your child join/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Send answers" })).toBeDisabled();
  click("Back to questions");
  expect(screen.getByLabelText("Form title")).toHaveValue("Museum trip");
  click("Preview");
  expect(mock.save).not.toHaveBeenCalled();
  click("Publish form");
  await waitFor(() =>
    expect(mock.save).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Museum trip", fields: formTemplates.trip.fields, publish: true }),
    ),
  );
});
it.each([false, true])(
  "offers the appropriate removal and preserves the revision opened for editing (has answers %s)",
  async (hasAnswers) => {
    mock.hasAnswers = hasAnswers;
    const form = { ...formTemplates.leave, _id: "fixture", revision: 2, status: "open" };
    mock.rows = [form];
    const view = render(<SchoolFormsAdmin />);
    click("Student leave request open");
    click("Edit form");
    mock.rows = [{ ...form, revision: 3 }];
    view.rerender(<SchoolFormsAdmin />);
    click("Save changes");
    await waitFor(() =>
      expect(mock.save).toHaveBeenCalledWith(
        expect.objectContaining({ revision: 2, id: "fixture", publish: false }),
      ),
    );
    click("Student leave request open");
    click(hasAnswers ? "Archive form" : "Delete form");
    click("Cancel");
    expect(mock.remove).not.toHaveBeenCalled();
    click(hasAnswers ? "Archive form" : "Delete form");
    click(hasAnswers ? "Yes, archive" : "Yes, delete");
    await waitFor(() =>
      expect(mock.remove).toHaveBeenCalledWith({
        revision: 3,
        id: "fixture",
        action: hasAnswers ? "archive" : "delete",
      }),
    );
  },
);
