import { renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useMediaUpload } from "@/components/admin/use-media-upload";

import { webcrypto } from "node:crypto";
const mocks = vi.hoisted(() => ({ generate: vi.fn(), finalize: vi.fn(), session: "session-a" }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ userId: "staff", sessionId: mocks.session }) }));
vi.mock("convex/react", () => ({
  useConvex: () => ({ url: "https://primary.convex.cloud" }),
  useMutation: (ref: string) => (ref === "generate" ? mocks.generate : mocks.finalize),
}));
vi.mock("@/components/admin/convex-api", () => ({
  mediaApi: { generateUploadUrl: "generate", finalizeUpload: "finalize" },
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  sessionStorage.clear();
  mocks.session = "session-a";
});
it("retries registration of the same stored file when finalization was interrupted", async () => {
  mocks.generate.mockResolvedValue("https://storage.example.test");
  const upload = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => ({ storageId: "synthetic-storage-id" }) });
  vi.stubGlobal("fetch", upload);
  mocks.finalize.mockRejectedValueOnce(new Error("interrupted")).mockResolvedValueOnce("media");
  const { result } = renderHook(() => useMediaUpload());
  const file = new File(["fixture"], "fixture.png", { type: "image/png" });
  await expect(result.current(file, "Photo", "gallery")).rejects.toThrow("interrupted");
  await expect(result.current(file, "Photo", "gallery")).resolves.toBe("synthetic-storage-id");
  expect(upload).toHaveBeenCalledTimes(1);
  expect(mocks.finalize).toHaveBeenCalledTimes(2);
});

it("recognizes reselected bytes after a remount but isolates different sessions", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const file = () =>
    Object.assign(new File(["fixture"], "example.png", { type: "image/png" }), {
      arrayBuffer: async () => new TextEncoder().encode("fixture").buffer,
    });
  const upload = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ storageId: "fixture-id" }) });
  vi.stubGlobal("fetch", upload);
  mocks.generate.mockResolvedValue("https://storage.example.test");
  mocks.finalize.mockRejectedValue(new Error("interrupted"));
  for (const session of ["session-a", "session-a", "session-b"]) {
    mocks.session = session;
    const hook = renderHook(() => useMediaUpload());
    await expect(hook.result.current(file(), "", "")).rejects.toThrow("interrupted");
    hook.unmount();
  }
  expect(upload).toHaveBeenCalledTimes(2);
});
it("rejects unsupported and empty files before allocating storage", async () => {
  const hook = renderHook(() => useMediaUpload());
  for (const file of [
    new File(["example"], "file.txt", { type: "unknown/type" }),
    new File([], "empty.png", { type: "image/png" }),
  ]) {
    await expect(hook.result.current(file, "", "")).rejects.toThrow();
  }
  expect(mocks.generate).not.toHaveBeenCalled();
});
