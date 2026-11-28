import { AdminCollectionPage } from "@/components/admin/content-manager";

export default async function AdminHomeCardsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  return <AdminCollectionPage section={(await searchParams).section} collection="homeHighlights" />;
}
