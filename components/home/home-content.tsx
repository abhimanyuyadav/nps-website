import { Suspense } from "react";
import { AboutSection } from "@/components/home/about-section";
import { AlumniSection } from "@/components/home/alumni-section";
import { EcaActivities } from "@/components/home/eca-activities";
import { GalleryPreview } from "@/components/home/gallery-preview";
import { NoticeBar } from "./notice-bar";
import { HomeShortcuts, HomeLatestNotices } from "./home-shortcuts";
import { HomeHero } from "./home-hero";
import { ManagementMessage } from "@/components/home/management-message";
import { NewsEvents } from "@/components/home/news-events";
import type { PublicHome } from "@/lib/data/home";

export function HomeContent({
  site,
  sections,
  publishedSlides,
  aboutPillars,
  ecaCards,
  news,
  notices,
  noticeBar,
  events,
  leaders,
  testimonials,
  albums,
}: PublicHome) {
  const compact = !site.classicHomepage;
  const slides = (
    <>
      {noticeBar?.length > 0 && <NoticeBar notices={noticeBar} />}
      <HomeHero
        compact={compact}
        slides={publishedSlides}
        hero={sections.hero}
        site={{ schoolName: site.schoolName, description: site.description, location: site.location }}
      />
    </>
  );
  return (
    <>
      {compact ? (
        <div className="home-opening">
          {slides}
          <HomeShortcuts />
        </div>
      ) : slides}
      {compact && <HomeLatestNotices notices={notices} />}

      <div className="home-deferred-section">
        <Suspense fallback={null}>
          <AboutSection site={site} section={sections.about} pillars={aboutPillars} />
        </Suspense>
      </div>
      <div className="home-deferred-section">
        <Suspense fallback={null}>
          <ManagementMessage leaders={leaders} section={sections.management} />
        </Suspense>
      </div>
      <div className="home-deferred-section">
        <Suspense fallback={null}>
          <NewsEvents news={news} events={events} notices={compact ? [] : notices} section={sections.news} />
        </Suspense>
      </div>
      <div className="home-deferred-section">
        <Suspense fallback={null}>
          <EcaActivities section={sections.eca} cards={ecaCards} />
        </Suspense>
      </div>
      <div className="home-deferred-section">
        <Suspense fallback={null}>
          <GalleryPreview albums={albums} section={sections.gallery} />
        </Suspense>
      </div>
      <div className="home-deferred-section">
        <Suspense fallback={null}>
          <AlumniSection testimonials={testimonials} section={sections.alumni} />
        </Suspense>
      </div>
    </>
  );
}
