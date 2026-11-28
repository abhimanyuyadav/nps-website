import { ConvexHttpClient } from "convex/browser";

export function schoolContentClient() {
  const url = process.env.SCHOOL_CONTENT_URL;
  return url ? new ConvexHttpClient(url) : null;
}

export function eventContentClient() {
  const url = process.env.NPS_EVENT_CONTENT_URL ?? process.env.SCHOOL_CONTENT_URL;
  return url && url !== process.env.CONVEX_CLOUD_URL ? new ConvexHttpClient(url) : null;
}
