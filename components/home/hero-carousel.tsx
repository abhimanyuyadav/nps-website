"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export type HeroSlide = {
  src: string;
  alt: string;
  caption: string;
};

// Give visitors enough time to read each institutional message. A longer
// interval also prevents an automatic full-viewport repaint during the page's
// initial Core Web Vitals measurement window.
const INTERVAL_MS = 7000;
const CROSSFADE_MS = 700;

export function HeroCarousel({
  slides,
  children,
  compact = false,
}: {
  slides: readonly HeroSlide[];
  children: ReactNode;
  compact?: boolean;
}) {
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState(0);
  const [previousIndex, setPreviousIndex] = useState<number | null>(null);
  const [interactionPaused, setInteractionPaused] = useState(false);
  const [autoPlayPaused, setAutoPlayPaused] = useState(false);
  const [preparedFor, setPreparedFor] = useState<number | null>(null);
  const [reduced, setReduced] = useState(false);
  const count = slides.length;
  const paused = interactionPaused || autoPlayPaused;
  const nextIndex = count > 1 ? (index + 1) % count : null;

  const go = useCallback(
    (next: number) => {
      if (!count) return;
      const normalized = ((next % count) + count) % count;
      if (normalized === index) return;
      setPreviousIndex(index);
      setIndex(normalized);
    },
    [count, index],
  );

  useEffect(() => {
    if (previousIndex === null) return;
    const timer = window.setTimeout(() => setPreviousIndex(null), CROSSFADE_MS);
    return () => window.clearTimeout(timer);
  }, [index, previousIndex]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (paused || reduced || count < 2) return;
    const prepare = window.setTimeout(() => setPreparedFor(index), INTERVAL_MS - 2000);
    const timer = window.setTimeout(() => go(index + 1), INTERVAL_MS);
    return () => {
      window.clearTimeout(prepare);
      window.clearTimeout(timer);
    };
  }, [count, go, index, paused, reduced]);

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      go(index + 1);
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(index - 1);
    }
  }

  const active = slides[index] ?? slides[0];

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label="School highlights"
      data-layout={compact ? "quick-links" : "original"}
      onKeyDown={handleKeyDown}
      onTouchStart={(event) => {
        const point = event.touches[0];
        touch.current = event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null;
      }}
      onTouchEnd={(event) => {
        if (!touch.current) return;
        const point = event.changedTouches[0];
        const dx = point.clientX - touch.current.x;
        const dy = point.clientY - touch.current.y;
        touch.current = null;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)) go(index + (dx > 0 ? -1 : 1));
      }}
      onMouseEnter={() => setInteractionPaused(true)}
      onMouseLeave={() => setInteractionPaused(false)}
      onFocusCapture={() => setInteractionPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setInteractionPaused(false);
        }
      }}
      className="relative isolate min-h-[600px] overflow-hidden bg-[#12123a] text-white sm:min-h-[680px] lg:max-h-[860px] lg:min-h-[calc(100vh-116px)]"
    >
      {slides.map((slide, slideIndex) =>
        slideIndex === index ||
        slideIndex === previousIndex ||
        (preparedFor === index && slideIndex === nextIndex) ? (
          <div
            key={slide.src}
            aria-hidden={slideIndex !== index}
            className="slide-photo absolute inset-0 -z-30 ease-[cubic-bezier(.16,1,.3,1)]"
            style={{
              opacity: slideIndex === index ? 1 : 0,
              transition: `opacity ${CROSSFADE_MS}ms cubic-bezier(.16,1,.3,1)`,
            }}
          >
            <Image
              src={slide.src}
              alt={slideIndex === index ? slide.alt : ""}
              fill
              preload={slideIndex === 0 && index === 0}
              fetchPriority={
                slideIndex === 0 && index === 0 ? undefined : slideIndex === index ? "high" : "low"
              }
              loading={slideIndex === 0 && index === 0 ? undefined : "eager"}
              decoding="async"
              quality={slideIndex === 0 ? 65 : 75}
              sizes="100vw"
              className="object-cover object-center"
            />
          </div>
        ) : null,
      )}

      {/* Left-weighted scrim: dark enough to keep the headline readable, light
          enough that the photograph itself stays the subject of the section. */}
      <div className="slide-shade absolute inset-0 -z-20 bg-[linear-gradient(100deg,rgba(12,12,40,.82)_0%,rgba(18,18,58,.55)_34%,rgba(24,25,70,.16)_66%,rgba(24,25,70,.02)_100%)]" />
      <div className="absolute inset-x-0 bottom-0 -z-10 h-52 bg-gradient-to-t from-[#12123a]/90 via-[#12123a]/35 to-transparent" />

      <div className="slide-frame mx-auto flex min-h-[600px] max-w-7xl flex-col justify-center px-4 pt-20 pb-40 sm:min-h-[680px] sm:px-6 lg:min-h-[calc(100vh-116px)] lg:px-8">
        {children}
      </div>

      <div className="absolute inset-x-0 bottom-0">
        <div className="slide-tools mx-auto flex max-w-7xl flex-col gap-4 px-4 pb-8 sm:flex-row sm:items-end sm:justify-between sm:px-6 lg:px-8">
          {active && (
            <p
              key={active.caption}
              className="anim-fade-up max-w-md text-sm leading-6 font-semibold text-slate-200"
              aria-live={paused ? "polite" : "off"}
            >
              <span className="mr-3 inline-block text-[#f0bd3a]">
                {String(index + 1).padStart(2, "0")}
                <span className="text-slate-400">/{String(count).padStart(2, "0")}</span>
              </span>
              <span className="slide-caption">
                {compact && active.src === "/media/nps-hero-gate.png"
                  ? "Main school entrance"
                  : active.caption}
              </span>
            </p>
          )}

          {count > 0 && (
            <div className="slide-commands flex items-center gap-3">
              <div className="flex items-center gap-2" role="group" aria-label="Choose a slide">
                {slides.map((slide, slideIndex) => {
                  const isActive = slideIndex === index;
                  return (
                    <button
                      key={slide.src}
                      type="button"
                      aria-pressed={isActive}
                      aria-label={`Show slide ${slideIndex + 1}: ${slide.caption}`}
                      onClick={() => go(slideIndex)}
                      className={`h-1.5 overflow-hidden rounded-full transition-all duration-500 ${
                        isActive ? "w-12 bg-white/25" : "w-4 bg-white/25 hover:bg-white/50"
                      }`}
                    >
                      {isActive && (
                        <span
                          key={`${index}-${paused}-${reduced}`}
                          className="block h-full w-full bg-[#f0bd3a]"
                          style={
                            reduced
                              ? { transform: "scaleX(1)" }
                              : {
                                  transformOrigin: "left center",
                                  animationName: "nps-sweep",
                                  animationDuration: `${INTERVAL_MS}ms`,
                                  animationTimingFunction: "linear",
                                  animationFillMode: "both",
                                  animationPlayState: paused ? "paused" : "running",
                                }
                          }
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="ml-1 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (autoPlayPaused) setInteractionPaused(false);
                    setAutoPlayPaused((value) => !value);
                  }}
                  aria-label={autoPlayPaused ? "Resume slideshow" : "Pause slideshow"}
                  aria-pressed={autoPlayPaused}
                  className="grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur transition hover:bg-white/20"
                >
                  {autoPlayPaused ? <Play size={15} /> : <Pause size={15} />}
                </button>
                <button
                  type="button"
                  onClick={() => go(index - 1)}
                  aria-label="Previous slide"
                  className="grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur transition hover:bg-white/20"
                >
                  <ChevronLeft size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => go(index + 1)}
                  aria-label="Next slide"
                  className="grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur transition hover:bg-white/20"
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
