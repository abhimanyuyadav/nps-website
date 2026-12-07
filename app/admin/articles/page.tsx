import Link from "next/link";
import { DepartmentsBanner } from "@/components/admin/departments-banner";
import { ArticleReviewManager } from "@/components/admin/article-review-manager";
import { PageHeading } from "@/components/admin/page-heading";

export default async function AdminArticlesPage({
  searchParams,
}: {
  searchParams: Promise<{ photo?: string }>;
}) {
  const { photo } = await searchParams;
  return (
    <>
      <PageHeading
        eyebrow="Student publishing"
        title="Article review"
        description="Review student submissions and manage published articles."
      />
      <Link
        className="mb-4 inline-flex min-h-11 items-center font-bold text-sky-800 underline"
        href={photo === "banner" ? "/admin/articles" : "/admin/articles?photo=banner#student-articles-photo"}
      >
        {photo === "banner" ? "Back to article review" : "Change the Student articles background photo"}
      </Link>
      {photo === "banner" ? (
        <DepartmentsBanner section="articles" />
      ) : (
        <ArticleReviewManager key={photo} coverMode={photo === "cover"} />
      )}
    </>
  );
}
