"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { localePath, type SitePage } from "@/lib/i18n";
import { useI18n, useLocaleBase } from "../locale";
import { SearchButton } from "./search";

export interface MenuGroup {
  title: string;
  pages: { slug: string; title: string }[];
}

/** Every page of the docs at the left, with the search above; on narrow screens behind one button. */
export function DocsMenu({ groups }: { groups: MenuGroup[] }) {
  const d = useI18n().t.docs;
  const base = useLocaleBase();
  const current = /\/docs\/([a-z0-9-]+)$/.exec(usePathname())?.[1];
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLElement>(null);

  // The page one is on is in sight, also far down the menu.
  useEffect(() => {
    setOpen(false);
    const nav = list.current;
    const on = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && on && (on.offsetTop < nav.scrollTop || on.offsetTop > nav.scrollTop + nav.clientHeight - 60)) nav.scrollTop = on.offsetTop - nav.clientHeight / 3;
  }, [current]);

  return (
    <aside className="docs-side" data-open={open}>
      <div className="docs-side-head">
        <SearchButton />
        <button type="button" className="docs-side-toggle" aria-expanded={open} aria-controls="docs-menu" onClick={() => setOpen(!open)}>
          {d.menu}
          <ChevronDown aria-hidden />
        </button>
      </div>
      <nav id="docs-menu" ref={list} aria-label={d.menu}>
        {groups.map((g) => (
          <div key={g.title}>
            <h2>{g.title}</h2>
            <ul>
              {g.pages.map((p) => (
                <li key={p.slug}>
                  <Link href={localePath(`/docs/${p.slug}` as SitePage, base)} prefetch={false} aria-current={p.slug === current ? "page" : undefined}>
                    {p.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}

/** The sections of the page; the one being read is bright. */
export function OnThisPage({ sections }: { sections: { id: string; title: string }[] }) {
  const d = useI18n().t.docs;
  const [on, setOn] = useState(sections[0]?.id);
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    const check = () => {
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const passed = sections.filter((s) => (document.getElementById(s.id)?.getBoundingClientRect().top ?? Infinity) < 140);
      setOn((atEnd ? sections.at(-1) : (passed.at(-1) ?? sections[0]))?.id);
      const text = document.querySelector(".docs-article .doc-body")?.getBoundingClientRect();
      if (text) rail.current?.style.setProperty("--read", String(Math.min(1, Math.max(0, (window.innerHeight * 0.6 - text.top) / text.height))));
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, [sections]);
  return (
    <nav className="docs-toc" aria-label={d.onPage} ref={rail}>
      <h2>{d.onPage}</h2>
      <ul>
        {sections.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`} aria-current={s.id === on ? "true" : undefined}>
              {s.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
