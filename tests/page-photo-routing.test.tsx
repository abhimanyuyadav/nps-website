import { expect, it, vi } from "vitest";
import Activities from "@/app/(site)/campus-life/[section]/page";
import Admissions from "@/app/(site)/admissions/[section]/page";
import Department from "@/app/(site)/departments/[slug]/page";
import { isPagePhotoPath } from "@/lib/content/page-photos";
vi.mock("@/lib/data/public", () => ({
  getCmsPage: async () => null,
  getDepartment: async () => ({ name: "School science" }),
  getPageBannerPhoto: async (path: string) => {
    expect(isPagePhotoPath(path)).toBe(true);
    return "uploaded" + path;
  },
}));
it("routes the two Activities photos and the admissions photos independently", async () => {
  for (const [page, base, section] of [
    [Activities, "campus-life", "activities"],
    [Admissions, "admissions", "process"],
    [Admissions, "admissions", "eligibility"],
    [Admissions, "admissions", "fees-scholarships"],
  ] as const) {
    const view = await page({ params: Promise.resolve({ section }) });
    expect(view.props.bannerImage).toBe("uploaded/" + base + "/" + section);
    expect(view.props.sideImage).toBe("uploaded/" + base + "/" + section + "#side-photo");
  }
});
it("uses the selected department photo", async () => {
  const view = await Department({ params: Promise.resolve({ slug: "science" }) });
  expect(view.props.banner).toBe("uploaded/departments/science");
});
