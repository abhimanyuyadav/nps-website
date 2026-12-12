import Link from "next/link";
import { ArrowRight, CalendarDays, ClipboardList, GraduationCap, Megaphone, Phone } from "lucide-react";
import type { PublicPost } from "@/lib/data/public";

const shortcuts = [
  ["/notices", "Notices", Megaphone],
  ["/forms", "Forms", ClipboardList],
  ["/admissions", "Admissions", GraduationCap],
  ["/contact", "Contact", Phone],
] as const;

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kathmandu",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export function HomeShortcuts({ notices }: { notices: PublicPost[] }) {
  return (
    <>
      <nav className="home-shortcuts" aria-label="Quick links">
        <div>
          {shortcuts.map(([href, label, Icon]) => (
            <Link key={href} href={href} prefetch={false}>
              <Icon strokeWidth={1.65} aria-hidden="true" />
              {label}
              <ArrowRight aria-hidden="true" />
            </Link>
          ))}
        </div>
      </nav>
      {notices.length > 0 && (
        <section className="home-latest" aria-labelledby="home-notices-title">
          <p className="home-kicker">School updates</p>
          <h2 id="home-notices-title">Latest notices</h2>
          {notices.map(({ id, title, slug, publishedAt }) => (
            <Link key={id} href={`/notices/${slug}`} prefetch={false}>
              {publishedAt && Number.isFinite(Date.parse(publishedAt)) && (
                <time dateTime={publishedAt}>
                  <CalendarDays aria-hidden="true" />
                  {dateLabel.format(new Date(publishedAt))}
                </time>
              )}
              <span>{title}</span>
              <ArrowRight aria-hidden="true" />
            </Link>
          ))}
        </section>
      )}
    </>
  );
}
