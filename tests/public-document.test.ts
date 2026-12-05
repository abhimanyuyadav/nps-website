import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchQuery } from "convex/nextjs";
import { initialHistory } from "@/lib/content/school-history";
import { baselineSite, getCmsPage } from "@/lib/data/public";
import { renderPublicPage } from "@/lib/home-document/generated/public.mjs";

vi.mock("convex/nextjs", () => ({ fetchQuery: vi.fn() }));
afterEach(() => vi.unstubAllEnvs());
vi.mock("@/lib/data/public", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/data/public")>();
  return { ...actual, getSiteProfile: async () => actual.baselineSite, getCmsPage: vi.fn(async () => null) };
});
vi.mock("@/lib/server/form-configuration", () => ({ hasPublicFormConfiguration: () => true }));
const shell = {
  origin: "https://nepalpoliceschool.vercel.app",
  site: baselineSite,
  header: [],
  utility: [],
  footer: [],
  newsletterAvailable: true,
  search: {},
};
const parse = (response: { html: string }) => new DOMParser().parseFromString(response.html, "text/html");
describe("public documents", () => {
  it("renders the History timeline in HTML with a high-priority banner and valid school facts", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "");
    const doc = parse(await renderPublicPage({ ...shell, pathname: "/history" }));
    expect(doc.querySelector("#timeline li")).toBeTruthy();
    expect(doc.querySelector("article header img")?.getAttribute("fetchpriority")).toBe("high");
    expect(doc.querySelector("article dl > div > dt + dd")).toBeTruthy();
    expect(doc.querySelector('[data-school-control="HistoryPrincipals"]')).toBeNull();
  });
  it("includes the carousel and its client script only when staff have published principals", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://example.convex.cloud");
    const entries = [{ label: "Sample principal", detail: "Sample term", photo: "" }];
    vi.mocked(fetchQuery).mockResolvedValueOnce({
      content: { ...initialHistory, principals: entries },
      images: [],
      revision: 1,
    });
    const doc = parse(await renderPublicPage({ ...shell, pathname: "/history" }));
    const control = doc.querySelector('[data-school-control="HistoryPrincipals"]');
    expect(control?.querySelector("li")?.textContent).toContain("Sample principal");
    expect(JSON.parse(control!.getAttribute("data-props")!)).toEqual({ entries });
    expect(doc.querySelector('script[src*="HistoryPrincipals-"]')).toBeTruthy();
  });
  it("serves a usable contact form and loads the script for that form", async () => {
    const doc = parse(await renderPublicPage({ ...shell, pathname: "/contact" }));
    expect(doc.querySelector("main h1")?.textContent).toBeTruthy();
    expect(doc.querySelector('main [data-school-control="ContactForm"] form')).toBeTruthy();
    expect(doc.querySelector('script[src*="ContactForm-"]')).toBeTruthy();
    expect(doc.querySelector('script[src*="AdmissionsForm-"]')).toBeNull();
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(shell.origin + "/contact");
  });
  it("keeps token actions available during maintenance, with the original indexing restrictions", async () => {
    const doc = parse(
      await renderPublicPage({
        ...shell,
        site: { ...baselineSite, maintenanceMode: true },
        pathname: "/newsletter/confirm",
        search: { token: "sample" },
      }),
    );
    expect(doc.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, nofollow");
    expect(doc.querySelector('[data-school-control="TokenAction"]')?.getAttribute("data-props")).toContain(
      "sample",
    );
    const paused = parse(
      await renderPublicPage({
        ...shell,
        site: { ...baselineSite, maintenanceMode: true },
        pathname: "/contact",
      }),
    );
    expect(paused.querySelector("main")?.textContent).toContain("Scheduled maintenance");
    expect(paused.querySelector("form")).toBeNull();
  });
  it("returns the school 404 page for missing resources", async () => {
    const response = await renderPublicPage({ ...shell, pathname: "/unlisted-resource" });
    expect(response.status).toBe(404);
    expect(parse(response).querySelector('a[href="/search"]')).toBeTruthy();
    expect(parse(response).querySelector('meta[name="robots"]')?.getAttribute("content")).toContain(
      "noindex",
    );
  });
});

it("returns a script-free 404 for unknown CMS paths and keeps published pages readable", async () => {
  const input = { ...shell, pathname: "/sample/nested", cms: true };
  const missing = await renderPublicPage(input);
  expect(missing.status).toBe(404);
  expect(missing.html).not.toContain("<script");
  vi.mocked(getCmsPage).mockResolvedValueOnce({
    id: "demo",
    title: "Sample school page",
    slug: "sample/nested",
    body: "Approved text",
    template: "standard",
  });
  const published = await renderPublicPage(input);
  expect(published.status).toBe(200);
  expect(published.html).toContain("Sample school page");
  expect(getCmsPage).toHaveBeenLastCalledWith("sample/nested");
});
