import { fetchQuery } from "convex/nextjs";
import { api } from "@/convex/_generated/api";
import { HistoryPage } from "@/components/content/history-page";
import { initialHistory } from "@/lib/content/school-history";
import { contentMetadata } from "@/lib/content/public-metadata";
export const dynamic = "force-dynamic";
export const metadata = contentMetadata({
  title: "School history",
  description: "The beginnings, milestones and people of Nepal Police School, Garuda.",
  path: "/history",
});
export default async function Page() {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  const data = url
    ? await fetchQuery(api.history.published, {}, { url })
    : { content: initialHistory, images: [] };
  return <HistoryPage content={data.content} images={data.images} />;
}
