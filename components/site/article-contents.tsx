"use client";
import { useEffect, useRef, useState } from "react";
type Section = { id: string; title: string };
export function ArticleContents({ sections }: { sections: Section[] }) {
  const [current, setCurrent] = useState(sections[0]?.id);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const elements = sections.map(({ id }) => document.getElementById(id));
    let frame = 0;
    function sync() {
      frame = 0;
      let active = sections[0]?.id;
      for (const el of elements) {
        if (el && el.getBoundingClientRect().top <= 165) active = el.id;
      }
      setCurrent(active);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(sync);
    }
    sync();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [sections]);
  function links() {
    return sections.map(({ id, title }) => (
      <a
        key={id}
        href={"#" + id}
        aria-current={current === id ? "location" : undefined}
        onClick={() => {
          if (menu.current) menu.current.open = false;
        }}
      >
        {title}
      </a>
    ));
  }
  if (sections.length < 2) return null;
  return (
    <aside className="nps-story-toc">
      <nav aria-label="Article sections">
        <strong>In this article</strong>
        {links()}
      </nav>
      <details ref={menu}>
        <summary>Jump to a section</summary>
        <nav aria-label="Article sections">{links()}</nav>
      </details>
    </aside>
  );
}
