import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PagePhotoEditor } from "@/components/admin/page-photo-editor";
const m = vi.hoisted(() => ({ upload: vi.fn(), publish: vi.fn() }));
vi.mock("convex/react", () => ({ useMutation: () => m.publish, useQuery: () => null }));
vi.mock("@/components/admin/admin-gate", () => ({
  AdminFeatureGate: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/admin/use-media-upload", () => ({ useMediaUpload: () => m.upload }));
vi.mock("@/components/admin/content-manager", () => ({ MediaEditorControl: () => null }));
it("uploads and publishes for the page chosen by staff, and clears an unpublished choice when switching pages", async () => {
  m.upload.mockResolvedValue("photo-1");
  render(
    <PagePhotoEditor
      choices={[
        { path: "/privacy", label: "Privacy" },
        { path: "/downloads", label: "Downloads" },
      ]}
    />,
  );
  const choose = screen.getByRole("combobox", { name: "Choose the page" });
  const pick = () =>
    fireEvent.change(screen.getByLabelText("Upload a school photo"), {
      target: { files: [new File(["photo"], "school.jpg", { type: "image/jpeg" })] },
    });
  pick();
  await screen.findByText(/Photo uploaded/);
  fireEvent.change(choose, { target: { value: "/downloads" } });
  expect(screen.getByRole("button", { name: "Publish photo" })).toBeDisabled();
  pick();
  await screen.findByText(/Photo uploaded/);
  expect(m.publish).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Publish photo" }));
  await waitFor(() => expect(m.publish).toHaveBeenCalledWith({ path: "/downloads", storageId: "photo-1" }));
});
