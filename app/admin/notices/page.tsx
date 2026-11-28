import { AdminCollectionPage } from "@/components/admin/content-manager";

export default async function AdminNoticesPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  return <AdminCollectionPage section={(await searchParams).section} collection="notices" />;
}
