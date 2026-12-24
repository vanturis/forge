"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowUp, Menu, X } from "lucide-react";
import { REPO_URL } from "@/lib/constants";
import { localePath } from "@/lib/i18n";
import { LanguageSwitch, useI18n, useLocaleBase } from "./locale";

/** Links of the top bar: plain words side by side, on narrow screens a menu behind one button. */
export function TopLinks() {
  const { t } = useI18n();
  const path = usePathname();
  const base = useLocaleBase();
  const h = t.header;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const press = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", press);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", press);
    };
  }, [open]);

  return (
    <div className="nav" ref={ref}>
      <button type="button" className="nav-toggle" aria-expanded={open} aria-controls="nav-links" aria-label={h.menu} onClick={() => setOpen(!open)}>
        {open ? <X aria-hidden /> : <Menu aria-hidden />}
      </button>
      <ul className="nav-links" id="nav-links" data-open={open}>
        <li>
          <a href={localePath("/docs", base)} aria-current={/\/docs(\/|$)/.test(path) ? "page" : undefined}>
            {h.docs}
          </a>
        </li>
        <li>
          <a href={localePath("/stats", base)} aria-current={path.endsWith("/stats") ? "page" : undefined}>
            {h.liveStats}
          </a>
        </li>
        <li>
          <a href={localePath("/changelog", base)} aria-current={path.endsWith("/changelog") ? "page" : undefined}>
            {h.changelog}
          </a>
        </li>
        <li>
          <a href={REPO_URL}>{h.github}</a>
        </li>
        {/* the bar has its own switch where there is room for it */}
        <li className="nav-lang">
          <LanguageSwitch />
        </li>
      </ul>
    </div>
  );
}

/** Marks the page as scrolled: the top bar gets its surface only then. */
export function ScrollMark() {
  useEffect(() => {
    const root = document.documentElement;
    const mark = () => root.toggleAttribute("data-scrolled", window.scrollY > 24);
    mark();
    window.addEventListener("scroll", mark, { passive: true });
    return () => window.removeEventListener("scroll", mark);
  }, []);
  return null;
}

/** Back to the top, at the lower right once most of a screen is scrolled away; short pages never show it. */
export function BackToTop() {
  const label = useI18n().t.header.top;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const check = () => setShown(window.scrollY > window.innerHeight * 0.8);
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, []);
  const up = () => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  return (
    <button type="button" className="to-top" data-shown={shown} tabIndex={shown ? 0 : -1} aria-hidden={!shown} aria-label={label} title={label} onClick={up}>
      <ArrowUp aria-hidden />
    </button>
  );
}

/** The GitHub mark; lucide has no brand icons. */
export function GithubMark() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.3 9.39 7.86 10.91.58.1.79-.25.79-.56v-2.17c-3.2.7-3.87-1.37-3.87-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.7 1.25 3.35.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.26 5.67.41.36.78 1.06.78 2.13v3.16c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}
