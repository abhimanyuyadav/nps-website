import Link from "next/link";
import { PagePhotoEditor } from "@/components/admin/page-photo-editor";
import { getDiscoveryRoutes } from "@/lib/data/public";
import { discoveryPrefixes } from "@/lib/content/discovery";
import { isPagePhotoPath, pagePhotoLabels, photoCollections } from "@/lib/content/page-photos";
import { AdminCollectionPage } from "@/components/admin/content-manager";

import { DepartmentsBanner } from "@/components/admin/departments-banner";

const websitePageSections = new Set(["about", "academics", "campus-life", "admissions"]);

export default async function AdminPagesPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const { section } = await searchParams;
  if (section === "background-photos") {
    const groups = await Promise.all(
      (Object.keys(photoCollections) as (keyof typeof photoCollections)[]).map(async (collection) => {
        const rows = await getDiscoveryRoutes(collection);
        return rows
          .map(({ slug }) => ({
            path: discoveryPrefixes[collection] + "/" + slug,
            label: photoCollections[collection] + " · " + slug.replaceAll("-", " "),
          }))
          .filter((row) => isPagePhotoPath(row.path));
      }),
    );
    const choices = [
      ...Object.entries(pagePhotoLabels).map(([path, label]) => ({ path, label })),
      ...groups.flat(),
    ].sort((a, b) => a.label.localeCompare(b.label, "en"));
    return <PagePhotoEditor choices={choices} />;
  }
  return (
    <>
      <Link
        className="mb-4 inline-flex min-h-11 items-center font-bold text-sky-800 underline"
        href="/admin/pages?section=background-photos"
      >
        Change page background photos
      </Link>
      {section === "campus-life" && <DepartmentsBanner section="campus-life" />}
      <AdminCollectionPage
        collection="pages"
        initialSearch={section && websitePageSections.has(section) ? section : ""}
      />
    </>
  );
}
