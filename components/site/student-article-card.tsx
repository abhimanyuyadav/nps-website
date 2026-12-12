import Image from "@/components/site/public-image";
import Link from "next/link";
import { formatPublicDate, type PublicStudentArticle } from "@/lib/data/public";
export function StudentArticleCard({ article }: { article: PublicStudentArticle }) {
  const href = "/articles/" + article.slug;
  return (
    <article className="nps-story-card">
      <Link href={href} className="nps-story-picture" aria-label={article.title}>
        {article.featuredImageUrl && (
          <Image
            src={article.featuredImageUrl}
            alt={article.featuredImageAlt ?? ""}
            fill
            sizes="(max-width:760px) 100vw, 470px"
          />
        )}
      </Link>
      <div className="nps-story-copy">
        <p className="nps-story-label">{article.category}</p>
        <h2>
          <Link href={href}>{article.title}</Link>
        </h2>
        <p className="nps-story-meta">
          <strong>By {article.authorName}</strong> ·{" "}
          {article.readMinutes ? article.readMinutes + " min read" : formatPublicDate(article.publishedAt)}
        </p>
        <p className="nps-story-excerpt">{article.excerpt}</p>
        <Link className="nps-story-read" href={href}>
          Read article →
        </Link>
      </div>
    </article>
  );
}
