import { v } from "convex/values";
const entries = v.array(v.object({ label: v.string(), detail: v.string(), photo: v.string() }));
export const historyContent = v.object({
  title: v.string(),
  introduction: v.string(),
  story: v.string(),
  banner: v.string(),
  beginningPhoto: v.string(),
  journeyPhoto: v.string(),
  facts: entries,
  milestones: entries,
  achievements: entries,
  principals: entries,
  gallery: entries,
});
