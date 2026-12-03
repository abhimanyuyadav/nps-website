import { HistoryPrincipals } from "./history-principals";
import Link from "next/link";
import { CalendarDays, MapPin, GraduationCap, Award, Landmark, BookOpen, ArrowRight } from "lucide-react";
import { EditorialImage } from "@/components/site/public-image";
import { campusPhoto, gatePhoto, type SchoolHistory } from "@/lib/content/school-history";

const width = "mx-auto w-full max-w-7xl px-5 sm:px-8";
function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-5 font-serif text-3xl font-bold text-[#102f5b] before:mb-2 before:block before:h-0.5 before:w-10 before:bg-[#365d91]">
      {children}
    </h2>
  );
}
export function HistoryPage({
  content: h,
  images,
}: {
  content: SchoolHistory;
  images: { id: string; url: string }[];
}) {
  const urls = new Map(images.map((i) => [i.id, i.url]));
  const url = (ref: string) => (ref === campusPhoto || ref === gatePhoto ? ref : urls.get(ref));
  function photo(ref: string, alt: string, classes: string, sizes: string) {
    const src = url(ref);
    return (
      src && <EditorialImage src={src} alt={alt} width={960} height={540} sizes={sizes} className={classes} />
    );
  }
  const icons = [CalendarDays, MapPin, GraduationCap];
  return (
    <article className="bg-white pb-12 text-[#162c46]">
      <header className="relative isolate overflow-hidden bg-[#0c2c54] text-white">
        {photo(h.banner, "", "absolute inset-0 -z-20 h-full w-full object-cover object-center", "100vw")}
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-[#071e43] via-[#112f57]/80 to-[#112f57]/20" />
        <div className={width + " py-12 sm:py-20"}>
          <nav aria-label="Breadcrumb" className="mb-7 text-sm text-white/90">
            <Link href="/">Home</Link> / <Link href="/about">About</Link> / History
          </nav>
          <h1 className="font-serif text-5xl font-bold sm:text-7xl">{h.title}</h1>
          {h.introduction && (
            <p className="mt-4 max-w-xl font-serif text-xl italic sm:text-2xl">{h.introduction}</p>
          )}
          <div className="mt-6 h-1 w-14 bg-white" />
        </div>
      </header>
      <div className={width + " space-y-12 pt-10 sm:space-y-14"}>
        <section className="flex flex-col gap-7 lg:flex-row lg:items-start">
          {h.beginningPhoto && (
            <div className="mx-auto w-full max-w-md shrink-0 rounded border border-slate-100 bg-white p-2 shadow-md lg:mt-4 lg:w-1/4 lg:-rotate-2">
              {photo(
                h.beginningPhoto,
                "School photograph accompanying the founding story",
                "aspect-[4/3] w-full object-cover",
                "(min-width:1024px) 300px, 90vw",
              )}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <Heading>The Beginning</Heading>
            <p className="text-base leading-relaxed whitespace-pre-line">{h.story}</p>
          </div>
          {h.facts.length > 0 && (
            <dl className="grid gap-4 rounded-xl bg-[#edf3fa] p-5 sm:grid-cols-3 lg:w-52 lg:grid-cols-1">
              {h.facts.map((x, i) => {
                const Icon = icons[i % 3];
                return (
                  <div key={i} className="flex gap-3">
                    <Icon className="mt-1 shrink-0 text-[#214a78]" size={22} />
                    <div>
                      <dt className="text-sm">{x.label}</dt>
                      <dd className="mt-0.5 font-bold">{x.detail}</dd>
                    </div>
                  </div>
                );
              })}
            </dl>
          )}
        </section>
        {h.milestones.length > 0 && (
          <section id="timeline">
            <Heading>Our Journey Through Time</Heading>
            <div className="flex flex-col items-center gap-7 lg:flex-row">
              <ol className="w-full min-w-0 flex-1 space-y-3 border-l-2 border-[#c3d2e5] pl-5">
                {h.milestones.map((x, i) => (
                  <li
                    key={i}
                    className="relative flex flex-col gap-2 before:absolute before:top-3 before:-left-[27px] before:size-3 before:rounded-full before:bg-[#123c6b] sm:flex-row sm:items-baseline"
                  >
                    <strong className="w-fit shrink-0 rounded bg-[#123c6b] px-3 py-1 text-sm text-white">
                      {x.label}
                    </strong>
                    <span className="grow rounded bg-[#f1f4f8] px-3 py-2">{x.detail}</span>
                  </li>
                ))}
              </ol>
              {h.journeyPhoto &&
                photo(
                  h.journeyPhoto,
                  "School campus",
                  "max-h-64 w-full rounded-lg object-cover lg:w-2/5",
                  "(min-width:1024px) 480px, 95vw",
                )}
            </div>
          </section>
        )}
        {h.achievements.length > 0 && (
          <section>
            <Heading>Our Achievements</Heading>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-4">
              {h.achievements.map((x, i) => {
                const Icon = [Award, GraduationCap, Landmark, BookOpen][i % 4];
                return (
                  <div className="rounded-lg border border-[#d3dfed] p-5 text-center shadow-sm" key={i}>
                    <Icon aria-hidden className="mx-auto mb-3 text-[#214a78]" />
                    <h3 className="font-serif text-xl font-bold">{x.label}</h3>
                    <p className="mt-1 text-sm">{x.detail}</p>
                  </div>
                );
              })}
            </div>
          </section>
        )}
        <section>
          <Heading>Former Principals</Heading>
          {h.principals.length ? (
            <HistoryPrincipals>
              {h.principals.map((x, i) => (
                <li key={i} className="flex items-center gap-4 rounded-lg border border-slate-200 p-4">
                  {photo(x.photo, x.label, "size-20 shrink-0 rounded-md object-cover", "80px")}
                  <div>
                    <h3 className="font-serif text-lg font-bold">{x.label}</h3>
                    <p>{x.detail}</p>
                  </div>
                </li>
              ))}
            </HistoryPrincipals>
          ) : (
            <Link className="inline-flex items-center gap-2 font-semibold underline" href="/about/leadership">
              Meet the current school leaders <ArrowRight size={16} />
            </Link>
          )}
        </section>
        <section>
          <Heading>Our Historical Gallery</Heading>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-4">
            {h.gallery.map((x, i) => (
              <figure key={i}>
                <a href={url(x.photo)}>
                  {photo(
                    x.photo,
                    x.label,
                    "aspect-[3/2] w-full rounded-lg object-cover",
                    "(min-width:1024px) 280px, 90vw",
                  )}
                </a>
                <figcaption className="mt-2">
                  <strong>{x.label}</strong>
                  {x.detail && <p className="text-sm">{x.detail}</p>}
                </figcaption>
              </figure>
            ))}
          </div>
          <Link
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#113664] px-4 py-2 text-sm font-bold text-white"
            href="/campus-life/gallery"
          >
            View school gallery <ArrowRight size={16} />
          </Link>
        </section>
      </div>
    </article>
  );
}
