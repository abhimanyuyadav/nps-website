import { describe, expect, it, vi } from "vitest";
import { schoolContentSecurityPolicy } from "@/lib/server/browser-policy";

describe("public document styles", () => {
  it.each(["public", "none"] as const)("restricts %s documents to local stylesheets", (mode) => {
    const directives = schoolContentSecurityPolicy(mode).split("; ");
    expect(directives).toContain("style-src 'self'");
    expect(directives).toContain("style-src-attr 'none'");
    expect(directives.join("; ")).not.toContain("'unsafe-inline'");
  });

  it("applies strict styles to the same production documents that Next rewrites", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      const { default: config } = await import("../next.config");
      const headers = await config.headers!();
      const routes = await config.rewrites!();
      if (Array.isArray(routes) || !routes.beforeFiles) throw Error("Expected document rewrites before files");
      const expected = routes.beforeFiles.filter((r) => r.destination !== "/school-staff-sign-in");
      const strict = headers.filter((rule) => rule.headers.some((h) =>
        h.key === "Content-Security-Policy" && h.value.includes("style-src-attr 'none'")));
      expect(expected.some((r) => r.source === "/")).toBe(true);
      expect(strict.map(({ source, missing }) => ({ source, missing }))).toEqual(
        expected.map(({ source, missing }) => ({ source, missing })),
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("keeps the staff form submission and framing restrictions", () => {
    const directives = schoolContentSecurityPolicy("staff-form").split("; ");
    expect(directives).toContain("form-action 'none'");
    expect(directives).toContain("frame-ancestors 'none'");
    expect(directives.find((s) => s.startsWith("script-src "))).not.toContain("'unsafe-inline'");
  });
});
