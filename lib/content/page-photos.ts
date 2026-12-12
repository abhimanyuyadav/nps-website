export const pagePhotoLabels: Record<string, string> = {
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
      /^\/(?:about\/leadership|news|notices|events|campus-life\/gallery)\/[\p{L}\p{N}][\p{L}\p{M}\p{N}_-]*$/u.test(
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
