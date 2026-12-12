import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { GalleryItemsManager } from "@/components/admin/gallery-items-manager";
const save = vi.hoisted(() => vi.fn());
vi.mock("@/components/admin/admin-gate", () => ({
  AdminFeatureGate: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/admin/use-record-access", () => ({
  useRecordPages: () => ({ status: "Exhausted", results: [{ _id: "album" }] }),
}));
vi.mock("@/components/admin/content-manager", () => ({ itemLabel: () => "School photos" }));
vi.mock("@/components/admin/convex-api", () => ({ adminApi: {}, mediaApi: { listMedia: "library" } }));
vi.mock("convex/react", () => ({
  useMutation: () => save,
  usePaginatedQuery: (query: string) => ({
    status: "Exhausted",
    results:
      query === "library"
        ? [{ _id: "file", storageId: "replacement", mimeType: "image/jpeg", fileName: "real.jpg" }]
        : [
            {
              _id: "photo",
              storageId: "original",
              url: "/media/sports-day.png",
              thumbnailUrl: "/media/sports-day.png",
              mediaType: "image",
              alt: "Games",
              visible: true,
              order: 0,
            },
          ],
  }),
}));
afterEach(() => {
  cleanup();
  save.mockReset();
});
it.each([true, false])("can replace the preview without losing the item (upload %s)", async (replace) => {
  render(<GalleryItemsManager />);
  fireEvent.change(screen.getByRole("combobox", { name: /Selected album/ }), { target: { value: "album" } });
  fireEvent.click(screen.getByLabelText("Edit gallery item"));
  if (replace)
    fireEvent.change(screen.getByRole("combobox", { name: /Uploaded file/ }), { target: { value: "file" } });
  else fireEvent.click(screen.getByLabelText(/Show the saved photo/));
  fireEvent.click(screen.getByRole("button", { name: "Save gallery item" }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  const { id, item } = save.mock.calls[0][0];
  expect(id).toBe("photo");
  expect(item.storageId).toBe(replace ? "replacement" : "original");
  expect(item.thumbnailUrl).toBeUndefined();
  if (replace) expect(item.url).toBeUndefined();
});
