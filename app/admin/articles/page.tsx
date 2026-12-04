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
      <ArticleReviewManager key={photo} coverMode={photo === "cover"} />
    </>
  );
}
