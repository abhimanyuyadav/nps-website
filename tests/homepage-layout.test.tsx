import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { HomepageLayout } from "@/components/admin/homepage-layout";

const state = vi.hoisted(() => ({ classicHomepage: false, save: vi.fn() }));
vi.mock("convex/react", () => ({
  useQuery: () => ({ classicHomepage: state.classicHomepage }),
  useMutation: () => state.save,
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("asks for confirmation, restores the original and allows switching forward again", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
  const { rerender } = render(<HomepageLayout />);
  const restore = screen.getByRole("button", { name: "Restore original layout" });
  fireEvent.click(restore);
  expect(state.save).not.toHaveBeenCalled();
  fireEvent.click(restore);
  expect(state.save).toHaveBeenCalledWith({ classic: true });
  await screen.findByText(/Saved\./);
  state.classicHomepage = true;
  rerender(<HomepageLayout />);
  const forward = screen.getByRole("button", { name: "Use quick links layout" });
  state.save.mockRejectedValueOnce(new Error("denied"));
  fireEvent.click(forward);
  await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Could not save"));
  expect(state.save).toHaveBeenLastCalledWith({ classic: false });
  expect(confirm).toHaveBeenCalledTimes(3);
});
