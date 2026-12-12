import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/site/empty-state";
import Image from "@/components/site/public-image";
import { StudentArticleCard } from "@/components/site/student-article-card";
import { contentMetadata } from "@/lib/content/public-metadata";
import { studentArticlesDefaultImage } from "@/lib/content/student-articles-banner";
import { getCmsPage, getStudentArticlePage } from "@/lib/data/public";

export const metadata = contentMetadata({
  title: "Student articles",
  description: "Student writing reviewed before publication on the Nepal Police School, Garuda website.",
  path: "/articles",
});

export const dynamic = "force-dynamic";

export default async function ArticlesPage({ searchParams }: { searchParams: Promise<{ after?: string }> }) {
  const { after } = await searchParams;
  const [page, settings] = await Promise.all([
    getStudentArticlePage(25, after || null).catch(() => null),
    getCmsPage("articles").catch(() => null),
  ]);
  const articles = page?.articles ?? [];

  return (
    <>
      <section className="nps-story-listHero">
        <Image
          src={settings?.heroImageUrl || studentArticlesDefaultImage}
          alt=""
          fill
          sizes="100vw"
          loading="eager"
        />
        <div className="nps-story-inner">
          <Link href="/">Home</Link> › Articles<p className="nps-story-label">Student voices</p>
          <h1>Student articles</h1>
          <p>
            Ideas, reflections, and stories written by students and reviewed before publication on the school
            website.
          </p>
        </div>
      </section>
      <section className="nps-story-listWrap">
        <div>
          <p className="nps-story-review">
            <ShieldCheck size={16} aria-hidden="true" />
            Student writing reviewed by school staff
          </p>
          {articles.length ? (
            <div>
              {articles.map((article) => (
                <StudentArticleCard key={article.id} article={article} />
              ))}
            </div>
          ) : (
            <EmptyState
              title={page ? "No student articles published yet" : "Articles could not be loaded"}
              description={
                page
                  ? "Approved student writing will appear here after an administrator completes the review."
                  : "Please try opening the article list again."
              }
              actionLabel={page ? "Read school news" : "Open article list"}
              actionHref={page ? "/news" : "/articles"}
            />
          )}
          {(after || page?.nextCursor) && (
            <nav
              aria-label="Article pages"
              className="mt-8 flex flex-wrap gap-6 font-semibold text-indigo-800"
            >
              {after && <Link href="/articles">Newest articles</Link>}
              {page?.nextCursor && (
                <Link href={"/articles?after=" + encodeURIComponent(page.nextCursor)}>Older articles →</Link>
              )}
            </nav>
          )}
        </div>
      </section>
    </>
  );
}
