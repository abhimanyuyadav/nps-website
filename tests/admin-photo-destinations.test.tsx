import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import AdminNewsPage from "@/app/admin/news/page";
import targets from "@/api/admin-editor-targets.json";
import { destinations } from "@/lib/admin/ask-admin";
import { adminNavigation, primaryAdminNavigation } from "@/components/admin/admin-shell";
import { AdminCollectionPage } from "@/components/admin/content-manager";
import { filterWebsiteEditorSections, websiteEditorSectionsForRoles } from "@/components/admin/website-editor";

vi.mock("@/components/admin/use-media-upload", () => ({ useMediaUpload: () => vi.fn() }));
vi.mock("@/components/admin/admin-gate", () => ({
  AdminFeatureGate: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/admin/use-record-access", () => ({
  useRecordPages: () => ({
    results: [{ _id: "fixture-record", title: "Fixture", name: "Fixture", slug: "about", status: "draft" }],
    status: "Exhausted",
    loadMore: vi.fn(),
  }),
}));
vi.mock("convex/react", () => ({
  useMutation: () => vi.fn(),
  useQuery: () => ({ roles: ["admin"] }),
  usePaginatedQuery: () => ({ results: [], status: "Exhausted", loadMore: vi.fn() }),
}));
afterEach(cleanup);
const menu = adminNavigation.flatMap((group) => group.items);

it("keeps shared editor names searchable when a section already links to the editor", () => {
  const sections = websiteEditorSectionsForRoles(["admin"]);
  for (const query of ["open campus life", "क्याम्पस लाइफ"]) {
    const links = filterWebsiteEditorSections(sections, query).flatMap((section) =>
      section.destinations.map((item) => item.href),
    );
    expect(links).toContain("/admin/pages?section=campus-life");
  }
});

it("gives every role the same exact editor links in the directory and Ask Admin", () => {
  for (const role of ["admin", "publisher", "editor", "admissions"]) {
    const allowed = new Set(destinations(menu, [role], false, { directory: true }).map((page) => page.href));
    const site = websiteEditorSectionsForRoles([role]).flatMap((section) =>
      section.destinations.map((item) => item.href),
    );
    for (const href of site) expect(allowed.has(href), role + " " + href).toBe(true);
    if (role === "admin") {
      const reachable = new Set([
        ...site,
        ...primaryAdminNavigation.flatMap((group) => group.items.map((item) => item.href)),
      ]);
      for (const href of [...menu, ...targets].map((item) => item.href))
        expect(reachable.has(href), href).toBe(true);
    }
  }
});

const collections = {
  teachers: "teachers",
  leadership: "leadership",
  testimonials: "testimonials",
  programs: "programs",
  news: "news",
  events: "events",
  gallery: "gallery",
  pages: "pages",
  "home-sections": "homeSections",
} as const;
it.each(
  targets.filter(
    (target) =>
      new URL(target.href, "https://test.invalid").searchParams.has("photo") &&
      !target.href.startsWith("/admin/articles"),
  ),
)("opens the existing photo field when staff choose a record for $label", async ({ href }) => {
  const url = new URL(href, "https://test.invalid");
  const collection = collections[url.pathname.slice(7) as keyof typeof collections];
  const field = url.searchParams.get("photo");
  if (url.pathname === "/admin/news" && field === "banner") {
    const view = render(await AdminNewsPage({ searchParams: Promise.resolve({ photo: field }) }));
    expect(view.container.querySelector(url.hash + ' input[type="file"]')).toBeInTheDocument();
    return;
  }
  render(
    <SearchParamsContext.Provider value={url.searchParams}>
      <AdminCollectionPage collection={collection} />
    </SearchParamsContext.Provider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /^Edit Fixture$/i }));
  await waitFor(() => expect(document.activeElement?.getAttribute("data-photo-field")).toBe(field));
});
