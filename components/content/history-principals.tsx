"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { EditorialImage } from "@/components/site/public-image";
import type { HistoryEntry } from "@/lib/content/school-history";

export function HistoryPrincipals({ entries }: { entries: HistoryEntry[] }) {
  const list = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ previous: false, next: false });
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const check = () =>
      setEdges({ previous: el.scrollLeft > 1, next: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 });
    check();
    el.addEventListener("scroll", check, { passive: true });
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(check) : undefined;
    observer?.observe(el);
    return () => {
      el.removeEventListener("scroll", check);
      observer?.disconnect();
    };
  }, [entries]);
  function move(direction: number) {
    const el = list.current;
    if (el)
      el.scrollBy({
        left: direction * el.clientWidth,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
  }
  return (
    <div>
      <ul
        id="former-principals"
        aria-label="Former principals"
        ref={list}
        className="grid snap-x auto-cols-[85%] grid-flow-col gap-4 overflow-x-auto pb-2 sm:auto-cols-[calc((100%-1rem)/2)] lg:auto-cols-[calc((100%-2rem)/3)] [&>li]:snap-start"
      >
        {entries.map((x, i) => (
          <li key={i} className="flex items-center gap-4 rounded-lg border border-slate-200 p-4">
            {x.photo && (
              <EditorialImage
                src={x.photo}
                alt={x.label}
                width={80}
                height={80}
                sizes="80px"
                className="size-20 shrink-0 rounded-md object-cover"
              />
            )}
            <div>
              <h3 className="text-lg font-bold">{x.label}</h3>
              <p>{x.detail}</p>
            </div>
          </li>
        ))}
      </ul>
      {(edges.previous || edges.next) && (
        <div className="mt-2 flex justify-end gap-2">
          {([-1, 1] as const).map((direction) => (
            <button
              key={direction}
              type="button"
              aria-controls="former-principals"
              aria-label={direction === -1 ? "Previous principals" : "Next principals"}
              disabled={direction === -1 ? !edges.previous : !edges.next}
              onClick={() => move(direction)}
              className="rounded-full bg-[#123c6b] p-2 text-white disabled:opacity-40"
            >
              {direction === -1 ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
