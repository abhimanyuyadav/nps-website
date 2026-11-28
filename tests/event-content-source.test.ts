import { afterEach, expect, it, vi } from "vitest";
import { eventContentClient, schoolContentClient } from "../convex/lib/schoolContent";
afterEach(() => vi.unstubAllEnvs());
it("uses local event records even when other school content is on the archive", () => {
  vi.stubEnv("SCHOOL_CONTENT_URL", "https://archive.convex.cloud");
  vi.stubEnv("CONVEX_CLOUD_URL", "https://primary.convex.cloud");
  vi.stubEnv("NPS_EVENT_CONTENT_URL", "https://primary.convex.cloud");
  expect(eventContentClient()).toBeNull();
  expect(schoolContentClient()?.url).toBe("https://archive.convex.cloud");
});
it("preserves separate event catalogs and the legacy configuration", () => {
  vi.stubEnv("CONVEX_CLOUD_URL", "https://primary.convex.cloud");
  vi.stubEnv("SCHOOL_CONTENT_URL", "https://archive.convex.cloud");
  vi.stubEnv("NPS_EVENT_CONTENT_URL", undefined);
  expect(eventContentClient()?.url).toBe("https://archive.convex.cloud");
  vi.stubEnv("NPS_EVENT_CONTENT_URL", "https://events.convex.cloud");
  expect(eventContentClient()?.url).toBe("https://events.convex.cloud");
});
