export const pagePhotoLabels: Record<string, string> = {
  "/about/leadership": "Leadership - banner",
  "/about/testimonials": "Community voices - banner",
  "/campus-life/activities": "Activities - banner",
  "/campus-life/activities#side-photo": "Activities - side photo",
  "/events": "Events - banner",
  "/admissions#feature-photo": "Admissions - introduction photo",
  "/admissions/apply": "Admission enquiry - banner",
  "/admissions/process#side-photo": "Admissions process - side photo",
  "/admissions/eligibility#side-photo": "Admissions eligibility - side photo",
  "/admissions/fees-scholarships#side-photo": "Fees and scholarships - side photo",
  "/admissions/process": "Admissions process",
  "/admissions/eligibility": "Admissions eligibility",
  "/admissions/fees-scholarships": "Fees and scholarships",
  "/admissions/faq": "Admissions questions",
  "/campus-life/gallery": "School gallery",
  "/notices": "Notices",
  "/downloads": "Downloads",
  "/search": "Search",
  "/privacy": "Privacy",
  "/terms": "Terms of use",
  "/accessibility": "Accessibility",
};
export const photoCollections = {
  departments: "Department",
  teachers: "Teacher profile",
  leadership: "Leadership profile",
  news: "News story",
  notices: "Notice",
  events: "Event",
  galleryAlbums: "Gallery album",
} as const;
export function isPagePhotoPath(path: string) {
  return (
    Object.hasOwn(pagePhotoLabels, path) ||
    (path.length <= 240 &&
      /^\/(?:about\/leadership|departments|teachers|news|notices|events|campus-life\/gallery)\/[\p{L}\p{N}][\p{L}\p{M}\p{N}_-]*$/u.test(
        path,
      ) &&
      path !== "/events/cancel")
  );
}
export function withoutBuilding(url?: string | null) {
  if (!url) return undefined;
  try {
    if (new URL(url, "https://school.invalid").pathname === "/media/campus-hero.png") return undefined;
  } catch {
    return undefined;
  }
  return url;
}
