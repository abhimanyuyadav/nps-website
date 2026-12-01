import { renderHook } from "@testing-library/react";
import { makeFunctionReference } from "convex/server";
import { afterEach, expect, it, vi } from "vitest";
import { HistoricalWorkflow, useWorkflowMutation } from "@/components/admin/use-workflow-mutation";

const direct = vi.hoisted(() => vi.fn());
vi.mock("convex/react", () => ({ useMutation: () => direct }));
const job = makeFunctionReference<"mutation", { jobId: string }, { ok: boolean }>("admin:retryJob");
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("uses current workflow mutations directly", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  direct.mockResolvedValue({ ok: true });
  const { result } = renderHook(() => useWorkflowMutation(job));
  await expect(result.current({ jobId: "example" })).resolves.toEqual({ ok: true });
  expect(fetch).not.toHaveBeenCalled();
  expect(direct).toHaveBeenCalledWith({ jobId: "example" });
});

it("sends historical writes only through the current-roster check, including after a denial", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ok: true }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }));
  vi.stubGlobal("fetch", fetch);
  const { result } = renderHook(() => useWorkflowMutation(job), {
    wrapper: ({ children }) => <HistoricalWorkflow.Provider value>{children}</HistoricalWorkflow.Provider>,
  });
  await expect(result.current({ jobId: "example" })).resolves.toEqual({ ok: true });
  await expect(result.current({ jobId: "example" })).rejects.toThrow("staff access");
  expect(fetch).toHaveBeenCalledWith(
    "/admin/archive-access?operation=write",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ operation: "write", source: "admin:retryJob", params: { jobId: "example" } }),
    }),
  );
  expect(direct).not.toHaveBeenCalled();
});
