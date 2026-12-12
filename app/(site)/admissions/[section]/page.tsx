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
  const path = `/admissions/${section}`;
  const [bannerImage, sideImage] = await Promise.all([
    getPageBannerPhoto(path, content.image),
    getPageBannerPhoto(`${path}#side-photo`, content.image),
  ]);
  return (
    <StandardPage
      content={content}
      bannerImage={bannerImage}
      sideImage={sideImage}
      parentLabel="Admissions"
      parentHref="/admissions"
    />
  );
}
