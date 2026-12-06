"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Megaphone, Pause, Play } from "lucide-react";

export type BarNotice = { slug: string; title: string; headline: string };

export function NoticeBar({ notices, preview = false }: { notices: BarNotice[]; preview?: boolean }) {
  if (!notices.length) return null;
  return <NoticeRail notices={notices} preview={preview} />;
}

function NoticeRail({ notices, preview }: { notices: BarNotice[]; preview: boolean }) {
  const moving = notices.length > 1;
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({ width: 0, copies: 1 });
  const [paused, setPaused] = useState(true);
  const animation = useRef<Animation | null>(null);

  useEffect(() => {
    if (!moving || !viewport.current || !track.current) return;
    const rail = viewport.current;
    const row = track.current.firstElementChild!;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    function preference() {
      setPaused(media.matches);
    }
    preference();
    media.addEventListener("change", preference);
    const observer = new ResizeObserver(() => {
      const width = row.getBoundingClientRect().width;
      if (!width) return;
      const copies = Math.ceil(rail.clientWidth / width) + 1;
      setLayout((old) => (old.width === width && old.copies === copies ? old : { width, copies }));
    });
    observer.observe(row);
    observer.observe(rail);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", preference);
    };
  }, [moving]);

  useEffect(() => {
    if (!moving || !layout.width || !track.current) return;
    const loop = track.current.animate(
      [{ transform: "translate3d(0,0,0)" }, { transform: "translate3d(-" + layout.width + "px,0,0)" }],
      { iterations: Infinity, duration: (layout.width * 1000) / 44, easing: "linear" },
    );
    loop.pause();
    animation.current = loop;
    return () => {
      loop.cancel();
      animation.current = null;
    };
  }, [moving, layout.width]);

  useEffect(() => {
    const loop = animation.current,
      rail = viewport.current;
    if (!loop || !rail) return;
    function sync() {
      if (paused || document.hidden || rail!.matches(":has(:focus-visible)")) loop!.pause();
      else {
        rail!.scrollLeft = 0;
        loop!.play();
      }
    }
    sync();
    rail.addEventListener("focusin", sync);
    rail.addEventListener("focusout", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      rail.removeEventListener("focusin", sync);
      rail.removeEventListener("focusout", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [paused, moving, layout.width]);

  return (
    <section
      aria-label="Latest notices"
      className="nps-notice-bar"
      onClick={preview ? (event) => event.preventDefault() : undefined}
    >
      <div className="nps-notice-row">
        <span className="nps-notice-label">
          <Megaphone size={19} aria-hidden="true" />
          <b>Latest notices</b>
        </span>
        <div className="nps-notice-window" ref={viewport}>
          <div ref={track} className={moving ? "nps-notice-track" : ""}>
            {Array.from({ length: moving ? layout.copies : 1 }, (_, copy) => (
              <div key={copy} className="nps-notice-set" aria-hidden={copy ? true : undefined}>
                {notices.map((item) => (
                  <a
                    href={"/notices/" + encodeURIComponent(item.slug)}
                    key={item.slug}
                    tabIndex={copy ? -1 : undefined}
                    title={item.title}
                    aria-label={item.headline ? item.headline + " — " + item.title : undefined}
                    lang={/[\u0900-\u097f]/.test(item.headline || item.title) ? "ne" : undefined}
                  >
                    {item.headline || item.title}
                  </a>
                ))}
              </div>
            ))}
          </div>
        </div>
        {moving && (
          <button
            type="button"
            aria-label={paused ? "Play notices" : "Pause notices"}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
          </button>
        )}
        <Link
          prefetch={false}
          onClick={preview ? (event) => event.preventDefault() : undefined}
          className="nps-notice-all"
          href="/notices"
          aria-label="View all notices"
        >
          <b>View all</b>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
