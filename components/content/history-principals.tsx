"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

export function HistoryPrincipals({ children }: { children: ReactNode }) {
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
  }, [children]);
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
        {children}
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
