import Link from "next/link";
import { AdminCollectionPage } from "@/components/admin/content-manager";
import { DepartmentsBanner } from "@/components/admin/departments-banner";

export default async function AdminNewsPage({ searchParams }: { searchParams: Promise<{ photo?: string }> }) {
  const { photo } = await searchParams;
  if (photo === "banner") {
    return (
      <>
        <Link
          className="mb-4 inline-flex min-h-11 items-center font-bold text-sky-800 underline"
          href="/admin/news"
        >
          Back to news
        </Link>
        <DepartmentsBanner section="news" />
      </>
    );
  }
  return (
    <AdminCollectionPage collection="news">
      <Link
        className="inline-flex min-h-11 items-center font-bold text-sky-800 underline"
        href="/admin/news?photo=banner#news-photo"
      >
        Change the News background photo
      </Link>
    </AdminCollectionPage>
  );
}
