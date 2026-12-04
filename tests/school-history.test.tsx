import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { useState } from "react";
import { initialHistory, gatePhoto } from "@/lib/content/school-history";
import { HistoryPage } from "@/components/content/history-page";
import { HistoryManager } from "@/components/admin/history-manager";
const { publish } = vi.hoisted(() => ({ publish: vi.fn().mockResolvedValue(1) }));
vi.mock("convex/react", () => ({
  useQuery: () => ({ content: initialHistory, images: [], revision: 0 }),
  useMutation: () => publish,
}));
vi.mock("@/components/admin/admin-gate", () => ({
  AdminFeatureGate: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/admin/use-media-upload", () => ({ useMediaUpload: () => vi.fn() }));
vi.mock("@/components/admin/content-manager", () => ({ MediaEditorControl: () => null }));
function TestEditor({ section = "story" }: { section?: string }) {
  const [params, setParams] = useState(new URLSearchParams({ section }));
  vi.spyOn(window.history, "pushState").mockImplementation((_data, _unused, url) => {
    setParams(new URL(String(url), window.location.href).searchParams);
  });
  return (
    <SearchParamsContext.Provider value={params}>
      <HistoryManager />
    </SearchParamsContext.Provider>
  );
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  publish.mockClear();
});
it("shows ordered history, a principal with a portrait, and gallery captions", () => {
  const content = {
    ...initialHistory,
    principals: [{ label: "Example Head", detail: "Example term", photo: gatePhoto }],
  };
  render(<HistoryPage content={content} images={[]} />);
  expect(screen.getByRole("heading", { name: "Our History" })).toBeTruthy();
  expect(screen.getByRole("img", { name: "Example Head" })).toBeTruthy();
  expect(screen.getByText("Example term")).toBeTruthy();
  expect(screen.getByRole("img", { name: "The school entrance" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "View school gallery" }).getAttribute("href")).toBe(
    "/campus-life/gallery",
  );
});
it("lets staff add a principal, reorder milestones and publish their edits together", async () => {
  render(<TestEditor />);
  fireEvent.click(screen.getByRole("button", { name: "Former principals" }));
  fireEvent.click(screen.getByRole("button", { name: "Add former principal" }));
  fireEvent.change(screen.getByLabelText("Name", { exact: true }), { target: { value: "Example Head" } });
  fireEvent.change(screen.getByLabelText("Years served"), { target: { value: "Example term" } });
  fireEvent.click(screen.getByRole("button", { name: "Timeline" }));
  const section = screen.getByRole("heading", { name: "Timeline" }).closest("section")!;
  fireEvent.click(within(section).getAllByRole("button", { name: "Move down" })[0]);
  expect(publish).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Publish history page" }));
  await waitFor(() => expect(screen.getByRole("status").textContent).toContain("History page published"));
  expect(publish).toHaveBeenCalledWith({
    revision: 0,
    content: expect.objectContaining({
      milestones: [initialHistory.milestones[1], initialHistory.milestones[0], initialHistory.milestones[2]],
      principals: [{ label: "Example Head", detail: "Example term", photo: "" }],
    }),
  });
});

it.each([
  ["banner", "Banner photo"],
  ["beginning", "Photo beside the school story"],
  ["journey", "Photo beside the timeline"],
])("opens only the requested History photo for %s", (section, label) => {
  render(<TestEditor section={section} />);
  const summary = Array.from(document.querySelectorAll("summary")).find((el) => el.textContent === label);
  expect(summary?.parentElement).toHaveAttribute("open");
  expect(document.querySelectorAll("details[open]")).toHaveLength(1);
});
