import { renderHook } from "@testing-library/react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { useMediaUpload } from "@/components/admin/use-media-upload";

import { File as NodeFile } from "node:buffer";
import { webcrypto } from "node:crypto";
const mocks = vi.hoisted(() => ({
  generate: vi.fn(),
  stage: vi.fn(),
  finalize: vi.fn(),
  session: "session-a",
}));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ userId: "staff", sessionId: mocks.session }) }));
vi.mock("convex/react", () => ({
  useConvex: () => ({ url: "https://primary.convex.cloud", mutation: mocks.generate, action: mocks.stage }),
  useMutation: (ref: string) => (ref === "generate" ? mocks.generate : mocks.finalize),
}));
vi.mock("@/components/admin/convex-api", () => ({
  mediaApi: { generateUploadUrl: "generate", finalizeUpload: "finalize" },
}));
beforeEach(() => {
  vi.stubGlobal("File", NodeFile);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  sessionStorage.clear();
  mocks.session = "session-a";
});
it("retries registration of the same stored file when finalization was interrupted", async () => {
  const upload = mocks.stage.mockResolvedValue("synthetic-storage-id");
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
  const upload = mocks.stage.mockResolvedValue("fixture-id");
  mocks.finalize.mockRejectedValue(new Error("interrupted"));
  for (const session of ["session-a", "session-a", "session-b"]) {
    mocks.session = session;
    const hook = renderHook(() => useMediaUpload());
    await expect(hook.result.current(file(), "", "")).rejects.toThrow("interrupted");
    hook.unmount();
  }
  expect(upload).toHaveBeenCalledTimes(2);
});
it("shows a safe explanation and never registers a rejected photo", async () => {
  mocks.stage.mockRejectedValueOnce(new Error("internal error"));
  const hook = renderHook(() => useMediaUpload());
  await expect(
    hook.result.current(new File(["example"], "wrong.png", { type: "image/png" }), "", ""),
  ).rejects.toThrow("Photo blocked");
  expect(mocks.finalize).not.toHaveBeenCalled();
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
