import { AdminCollectionPage } from "@/components/admin/content-manager";

export default async function AdminHomeSectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  return <AdminCollectionPage section={(await searchParams).section} collection="homeSections" />;
}
