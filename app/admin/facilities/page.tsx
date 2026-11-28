import { AdminCollectionPage } from "@/components/admin/content-manager";

export default async function AdminFacilitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  return <AdminCollectionPage section={(await searchParams).section} collection="facilities" />;
}
