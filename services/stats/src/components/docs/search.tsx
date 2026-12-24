"use client";

import { createContext, useCallback, useContext, useDeferredValue, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowRight, ArrowUp, Search, TriangleAlert, X } from "lucide-react";
import { localePath, type Locale, type SitePage } from "@/lib/i18n";
import { toSearchDocs, type DocEntry, type DocsIndex, type DocSearchEntry } from "@/lib/docs/entries-client";
import { createIndex, search, type Piece, type SearchIndex } from "@/lib/docs/search";
import { Skeleton } from "../blocks";
import { useI18n, useLocaleBase } from "../locale";
import { Blocks } from "./blocks";

interface Loaded {
  index: SearchIndex<DocSearchEntry>;
  popular: DocSearchEntry[];
  /** the sections of every page, for the preview of a page */
  sections: Map<string, DocEntry[]>;
}

const loads = new Map<Locale, Promise<Loaded>>();

/** Loaded once per language, when the search is about to be used. */
function load(locale: Locale): Promise<Loaded> {
  let p = loads.get(locale);
  if (!p) {
    p = fetch(`/api/docs/${locale}`)
      .then((r) => (r.ok ? (r.json() as Promise<DocsIndex>) : Promise.reject(new Error(String(r.status)))))
      .then(({ entries, popular }) => {
        const docs = toSearchDocs(entries);
        const sections = new Map<string, DocEntry[]>();
        for (const e of entries) if (e.id) sections.set(e.slug, [...(sections.get(e.slug) ?? []), e]);
        return { index: createIndex(docs), sections, popular: popular.flatMap((slug) => docs.find((d) => d.slug === slug && !d.entry.id) ?? []) };
      });
    p.catch(() => loads.delete(locale));
    loads.set(locale, p);
  }
  return p;
}

const SearchContext = createContext<{ open: () => void; warm: () => void }>({ open: () => {}, warm: () => {} });

/** Holds the search window of the docs and its shortcuts: Ctrl+K (Cmd+K), and "/" outside of fields. */
export function DocsSearch({ children }: { children: ReactNode }) {
  const { locale } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const [shown, setShown] = useState(false);
  const open = useCallback(() => {
    setShown(true);
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  const warm = useCallback(() => void load(locale).catch(() => {}), [locale]);

  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      const k = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k";
      if (!k && (e.key !== "/" || typing || e.ctrlKey || e.metaKey || e.altKey)) return;
      if (!k && document.querySelector("dialog[open]")) return;
      e.preventDefault();
      if (k && dialog.current?.open) dialog.current.close();
      else open();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open]);

  const value = useMemo(() => ({ open, warm }), [open, warm]);
  return (
    <SearchContext.Provider value={value}>
      {children}
      <dialog ref={dialog} className="docs-search" onClose={() => setShown(false)} onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}>
        {shown && <SearchBody close={() => dialog.current?.close()} />}
      </dialog>
    </SearchContext.Provider>
  );
}

/** Looks like the field it opens. */
export function SearchButton({ large }: { large?: boolean }) {
  const { open, warm } = useContext(SearchContext);
  const s = useI18n().t.docs.search;
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)), []);
  return (
    <button type="button" className={large ? "docs-find docs-find-large" : "docs-find"} aria-haspopup="dialog" aria-label={s.open} onClick={open} onPointerEnter={warm} onFocus={warm}>
      <Search aria-hidden />
      <span>{large ? s.placeholder : s.short}</span>
      <kbd>{mac ? "⌘" : s.key} K</kbd>
    </button>
  );
}

const Marked = ({ pieces }: { pieces: Piece[] }) => pieces.map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : p.text));

interface Row {
  doc: DocSearchEntry;
  title: Piece[];
  text: Piece[];
}

function SearchBody({ close }: { close: () => void }) {
  const { t, locale } = useI18n();
  const base = useLocaleBase();
  const router = useRouter();
  const s = t.docs.search;
  const listId = useId();
  const list = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<Loaded | "failed" | null>(null);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const asked = useDeferredValue(query.trim());

  const fetchIndex = useCallback(() => {
    setData(null);
    load(locale).then(setData, () => setData("failed"));
  }, [locale]);
  useEffect(fetchIndex, [fetchIndex]);

  const ready = data && data !== "failed" ? data : null;
  const result = useMemo(() => (ready && asked ? search(ready.index, asked) : null), [ready, asked]);
  const found = !!result?.hits.length;
  const rows: Row[] = useMemo(() => {
    if (result?.hits.length) return result.hits.map((h) => ({ doc: h.doc, title: h.title, text: h.snippet }));
    return (ready?.popular ?? []).map((doc) => ({ doc, title: [{ text: doc.title, hit: false }], text: [{ text: doc.text, hit: false }] }));
  }, [result, ready]);

  useEffect(() => {
    setAt(0);
    list.current?.scrollTo({ top: 0 });
  }, [asked]);

  const href = (e: DocEntry) => `${localePath(`/docs/${e.slug}` as SitePage, base)}${e.id ? `#${e.id}` : ""}`;
  const chosen = rows[Math.min(at, rows.length - 1)];

  const key = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && rows.length) {
      e.preventDefault();
      const next = (at + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length;
      setAt(next);
      list.current?.querySelector(`[data-row="${next}"]`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && chosen) {
      e.preventDefault();
      close();
      router.push(href(chosen.doc.entry));
    }
  };

  return (
    <div className="docs-search-body">
      <div className="docs-search-field">
        <Search aria-hidden />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={key}
          placeholder={s.placeholder}
          aria-label={s.open}
          role="combobox"
          aria-expanded
          aria-autocomplete="list"
          aria-controls={listId}
          aria-activedescendant={chosen ? `${listId}-${Math.min(at, rows.length - 1)}` : undefined}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={200}
        />
        <button type="button" onClick={close} aria-label={s.close} title={s.close}>
          <X aria-hidden />
        </button>
      </div>

      <div className="docs-search-main">
        {data === "failed" ? (
          <div className="docs-search-empty" role="alert">
            <TriangleAlert aria-hidden />
            <p>{s.failed}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={fetchIndex}>
              {s.retry}
            </button>
          </div>
        ) : (
          <>
            <div className="docs-search-list" ref={list}>
              <p className="docs-search-label" role="status">
                {!ready ? <span className="sr-only">{s.loading}</span> : !asked ? t.docs.popular : !found ? `${s.nothing} ${s.nothingHint}` : result?.corrected ? s.corrected(result.corrected) : s.count(rows.length)}
                {!ready && <Skeleton width="6rem" />}
              </p>
              <div role="listbox" id={listId} aria-label={s.results}>
                {!ready
                  ? [58, 44, 66, 50, 61, 47].map((w, i) => (
                      <div key={i} className="docs-hit">
                        <strong>
                          <Skeleton width={`${w}%`} />
                        </strong>
                        <span className="docs-hit-text">
                          <Skeleton width={`${w + 28}%`} />
                        </span>
                      </div>
                    ))
                  : rows.map((r, i) => (
                      <Link
                        key={r.doc.key}
                        id={`${listId}-${i}`}
                        href={href(r.doc.entry)}
                        prefetch={false}
                        role="option"
                        aria-selected={r === chosen}
                        tabIndex={-1}
                        data-row={i}
                        className="docs-hit"
                        onPointerMove={() => setAt(i)}
                        onClick={(e) => !(e.ctrlKey || e.metaKey || e.shiftKey) && close()}
                      >
                        <strong>
                          <Marked pieces={r.title} />
                          {r.doc.page && <span>{r.doc.page}</span>}
                        </strong>
                        <span className="docs-hit-text">
                          <Marked pieces={r.text} />
                        </span>
                      </Link>
                    ))}
              </div>
            </div>
            <div className="docs-search-answer">
              {chosen && (
                <article key={chosen.doc.key} className="doc-body">
                  <h2>{chosen.doc.title}</h2>
                  <Blocks body={chosen.doc.entry.body.filter((b) => typeof b === "string" || !("shot" in b))} locale={locale} base={base} />
                  {!chosen.doc.entry.id && (
                    <ul className="docs-search-sections">
                      {ready?.sections.get(chosen.doc.slug)?.map((e) => (
                        <li key={e.id}>
                          <Link href={href(e)} prefetch={false} onClick={close}>
                            {e.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Link className="landing-link" href={href(chosen.doc.entry)} prefetch={false} onClick={close}>
                    {s.openPage} <ArrowRight aria-hidden />
                  </Link>
                </article>
              )}
            </div>
          </>
        )}
      </div>

      <div className="docs-search-foot" aria-hidden>
        <span>
          <kbd>
            <ArrowUp />
          </kbd>
          <kbd>
            <ArrowDown />
          </kbd>
          {s.select}
        </span>
        <span>
          <kbd>Enter</kbd>
          {s.show}
        </span>
        <span>
          <kbd>Esc</kbd>
          {s.close}
        </span>
      </div>
    </div>
  );
}
