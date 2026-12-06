import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { NoticeBarEditor } from "@/components/admin/notice-bar-editor";
const save = vi.hoisted(() => vi.fn().mockResolvedValue(null));
vi.mock("convex/react", () => ({
  useQuery: () => ({ enabled: false, revision: 0, entries: [], selected: [] }),
  useMutation: () => save,
  usePaginatedQuery: () => ({
    results: ["A", "B", "C"].map((id) => ({ id, title: id, slug: id })),
    status: "Exhausted",
  }),
}));
vi.mock("@/components/home/notice-bar", () => ({ NoticeBar: () => null }));
it("adds, shortens, reorders and removes without publishing until saved", async () => {
  render(<NoticeBarEditor openInitially createNotice={() => {}} />);
  const picker = screen.getByRole("combobox");
  for (const id of ["A", "B", "C"]) fireEvent.change(picker, { target: { value: id } });
  fireEvent.change(screen.getAllByRole("textbox")[1], { target: { value: "सूचना" } });
  fireEvent.click(screen.getAllByText("Move up")[1]);
  fireEvent.click(screen.getAllByText("Remove from bar")[2]);
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("checkbox"));
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Save changes"));
  await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/Saved/));
  expect(save).toHaveBeenCalledWith({
    enabled: false,
    revision: 0,
    entries: [
      { id: "B", headline: "सूचना" },
      { id: "A", headline: "" },
    ],
  });
});
