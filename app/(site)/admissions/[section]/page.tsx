import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StandardPage } from "@/components/site/standard-page";
import { admissionPages } from "@/lib/content/site-pages";
import { cmsPageToStandard } from "@/lib/content/cms-page";
import { getCmsPage, getPageBannerPhoto } from "@/lib/data/public";
import { contentMetadata } from "@/lib/content/public-metadata";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ section: string }>;
}): Promise<Metadata> {
  const { section } = await params;
  const configured = await getCmsPage(`admissions/${section}`);
  const page = configured ? cmsPageToStandard(configured, "Admissions") : admissionPages[section];
  return page
    ? contentMetadata({
        title: page.title,
        description: page.description,
        seo: configured?.seo,
        path: `/admissions/${section}`,
      })
    : {};
}
export default async function AdmissionSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const configured = await getCmsPage(`admissions/${section}`);
  const content = configured ? cmsPageToStandard(configured, "Admissions") : admissionPages[section];
  if (!content) notFound();
  return <StandardPage content={content} bannerImage={await getPageBannerPhoto(`/admissions/${section}`, content.image)} parentLabel="Admissions" parentHref="/admissions" />;
}
