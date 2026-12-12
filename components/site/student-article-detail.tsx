import Link from "next/link";
import Image from "@/components/site/public-image";
import { ArticleContents } from "./article-contents";
import { formatPublicDate, type PublicStudentArticleDetail } from "@/lib/data/public";

export function StudentArticleDetail({ article }: { article: PublicStudentArticleDetail }) {
  const sections = [{ id: "opening", title: "Introduction" }];
  const seen = new Set(["opening"]);
  const blocks = article.body
    .trim()
    .split(/\r?\n\s*\r?\n/)
    .flatMap((block,index) => {
      const lines = block.trim().split(/\r?\n/);
      const heading = (line: string) =>
        /^#{1,6}\s+/.test(line) ||
        (line.length <= 75 &&
          line.split(/\s+/).length <= 12 &&
          !/[.!?।:;,]$/.test(line) &&
          (lines.length > 1 || block.trim() !== article.body.trim()));
      const title = lines[0].trim();
      if (heading(title)) {
        const label = title.replace(/^#{1,6}\s+/, "");
        const base =
          "section-" +
          (label
            .toLowerCase()
            .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
            .replace(/^-|-$/g, "") || "heading");
        let id = base,
          n = 2;
        while (seen.has(id)) id = base + "-" + n++;
        seen.add(id);
        sections.push({ id, title: label });
        return [
          <h2 id={id} tabIndex={-1} key={id}>
            {label}
          </h2>,
          ...(lines.length > 1 ? [<p key={id + "-body"}>{lines.slice(1).join("\n")}</p>] : []),
        ];
      }
      if (index === 0) {
        const split = block.trim().match(/^(.{6,200}?[.!?।])(?:\s+|$)([\s\S]*)$/);
        if (split)
          return [
            <p className="nps-story-lead" key="lead">
              {split[1]}
            </p>,
            ...(split[2] ? [<p key="lead-body">{split[2]}</p>] : []),
          ];
      }
      return [<p key={"p-" + seen.size + "-" + index}>{block}</p>];
    });
  const initials = article.authorName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => Array.from(w)[0])
    .join("");
  return (
    <div className="nps-story-reader">
      <section className="nps-story-hero">
        {article.featuredImageUrl && (
          <div className="nps-story-art">
            <Image
              src={article.featuredImageUrl}
              alt={article.featuredImageAlt ?? ""}
              fill
              sizes="(max-width:760px) 85vw, 60vw"
              loading="eager"
            />
          </div>
        )}
        <div className="nps-story-inner">
          <Link href="/articles">← Student articles</Link>
          <p className="nps-story-category">{article.category}</p>
          <h1>{article.title}</h1>
          <div className="nps-story-byline">
            <span className="nps-story-avatar">
              {article.authorPhoto ? (
                <Image
                  src={"data:image/webp;base64," + article.authorPhoto}
                  width={32}
                  height={32}
                  alt=""
                  unoptimized
                />
              ) : (
                initials
              )}
            </span>
            <strong>By {article.authorName}</strong>
            <span>·</span>
            {formatPublicDate(article.publishedAt)}
            <span>·</span>
            {Math.max(1, Math.ceil(article.body.trim().split(/\s+/).length / 200))} min read
          </div>
        </div>
      </section>
      <div className="nps-story-grid">
        <ArticleContents sections={sections} />
        <article id="opening" tabIndex={-1} className="nps-story-body">
          {blocks}
          {article.tags.length > 0 && <p aria-label="Article topics">{article.tags.join(" · ")}</p>}
          <footer>
            <h3>Student contribution, reviewed before publication</h3>
            <p>
              School staff reviewed this student&apos;s writing. This does not make the article an official school
              notice.
            </p>
            <Link href="/notices">View official notices</Link> ·{" "}
            <Link href="/articles">Back to all articles</Link>
          </footer>
        </article>
      </div>
    </div>
  );
}
