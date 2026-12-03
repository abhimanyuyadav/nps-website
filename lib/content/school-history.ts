export type HistoryEntry = { label: string; detail: string; photo: string };
export const historyGroups = ["facts", "milestones", "achievements", "principals", "gallery"] as const;
export type HistoryGroup = (typeof historyGroups)[number];
export type SchoolHistory = Record<HistoryGroup, HistoryEntry[]> & {
  title: string;
  introduction: string;
  story: string;
  banner: string;
  beginningPhoto: string;
  journeyPhoto: string;
};
export const campusPhoto = "/media/nps-campus-building.png";
export const gatePhoto = "/media/nps-hero-gate.png";
export const historyPhotos = (h: SchoolHistory) =>
  [
    h.banner,
    h.beginningPhoto,
    h.journeyPhoto,
    ...historyGroups.flatMap((key) => h[key].map((row) => row.photo)),
  ].filter(Boolean);
const entry = (label: string, detail: string, photo = "") => ({ label, detail, photo });
export const initialHistory: SchoolHistory = {
  title: "Our History",
  introduction: "Learning, discipline and service in Garuda since 2058 B.S.",
  story:
    "Nepal Police School, Garuda was established on 25 March 2002 (2058 B.S.) under the welfare programme of the Nepal Police Organization. It opened as a nonprofit school for the children of police personnel and civilian families.\n\nLocal land donors supported the school’s growth in Garuda, Rautahat. Today, it offers residential and day education from Nursery through Grade 12.",
  banner: campusPhoto,
  beginningPhoto: gatePhoto,
  journeyPhoto: campusPhoto,
  facts: [
    entry("Established", "2058 B.S. (2002 AD)"),
    entry("Location", "Garuda-8, Rautahat"),
    entry("Classes", "Nursery to Grade 12"),
  ],
  milestones: [
    entry("2058 B.S.", "Nepal Police School, Garuda opens on 25 March 2002."),
    entry("2026", "The school marks its 24th anniversary in its annual magazine, SAMPADA 2082."),
    entry("Today", "Day and residential students attend classes from Nursery through Grade 12."),
  ],
  achievements: [
    entry("24th anniversary", "Celebrated in SAMPADA 2082"),
    entry("Nursery to Grade 12", "Education from early years through secondary school"),
  ],
  principals: [],
  gallery: [
    entry("The school entrance", "Garuda, Rautahat", gatePhoto),
    entry("The campus building", "Garuda, Rautahat", campusPhoto),
  ],
};
