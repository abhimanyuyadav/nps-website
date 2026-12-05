import { notFound } from "next/navigation";
import { CmsPageTemplate } from "@/components/site/cms-page-template";
import { contentMetadata } from "@/lib/content/public-metadata";
import { getCmsPage } from "@/lib/data/public";

// Resolve once so the body and search metadata describe the same published version.
export async function renderCmsPage(slug: string, maintenance: boolean) {
  const page = await getCmsPage(slug);
  if (!page) notFound();
  return [
    maintenance ? null : <CmsPageTemplate page={page} />,
    contentMetadata({ title: page.title, description: page.summary, seo: page.seo, path: "/" + slug }),
  ] as const;
}
