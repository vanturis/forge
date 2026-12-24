import type { ReactNode } from "react";
import Link from "next/link";
import { ExternalLink, Info, TriangleAlert } from "lucide-react";
import type { Block } from "@/content/docs/types";
import { localePath, SITE_PAGES, type Locale, type LocaleBase, type SitePage } from "@/lib/i18n";
import { i18n } from "@/lib/messages";
import { parseInline, type Inline } from "@/lib/docs/text";
import { CopyCode } from "./copy";
import { SHOTS } from "./shots";

// No hooks here: the pages render this on the server, the preview of the search in the browser.

interface Ctx {
  locale: Locale;
  base: LocaleBase;
}

/** "git#commit" is a section of the docs, "/download" a page of the site, "#id" the same page. */
function docHref(href: string, base: LocaleBase): { href: string; kind: "docs" | "site" | "external" } {
  if (/^https?:/.test(href)) return { href, kind: "external" };
  if (href.startsWith("#")) return { href, kind: "docs" };
  if (href.startsWith("/")) return { href: (SITE_PAGES as readonly string[]).includes(href) ? localePath(href as SitePage, base) : href, kind: "site" };
  return { href: localePath(`/docs/${href}`, base), kind: "docs" };
}

function InlinePieces({ pieces, base }: { pieces: Inline[]; base: LocaleBase }): ReactNode {
  return pieces.map((p, i) => {
    if (p.kind === "text") return p.text;
    if (p.kind === "code") return <code key={i}>{p.text}</code>;
    if (p.kind === "bold")
      return (
        <strong key={i}>
          <InlinePieces pieces={p.children} base={base} />
        </strong>
      );
    if (p.kind === "keys")
      return (
        <span key={i} className="doc-keys">
          {p.keys.map((k) => (
            <kbd key={k}>{k}</kbd>
          ))}
        </span>
      );
    const { href, kind } = docHref(p.href, base);
    const text = <InlinePieces pieces={p.children} base={base} />;
    if (kind === "docs")
      return (
        <Link key={i} href={href} prefetch={false}>
          {text}
        </Link>
      );
    return (
      <a key={i} href={href}>
        {text}
        {kind === "external" && <ExternalLink aria-hidden />}
      </a>
    );
  });
}

export function InlineText({ text, base }: { text: string; base: LocaleBase }) {
  return <InlinePieces pieces={parseInline(text)} base={base} />;
}

function BlockView({ block, locale, base }: { block: Block } & Ctx) {
  const d = i18n(locale).t.docs;
  const inline = (text: string) => <InlineText text={text} base={base} />;
  if (typeof block === "string") return <p>{inline(block)}</p>;
  if ("steps" in block)
    return (
      <ol className="doc-steps">
        {block.steps.map((s, i) => (
          <li key={i}>
            <div>{inline(s)}</div>
          </li>
        ))}
      </ol>
    );
  if ("list" in block)
    return (
      <ul>
        {block.list.map((s, i) => (
          <li key={i}>{inline(s)}</li>
        ))}
      </ul>
    );
  if ("note" in block || "warn" in block) {
    const warn = "warn" in block;
    return (
      <div className="doc-note" data-kind={warn ? "warn" : "note"} role="note" aria-label={warn ? d.warning : d.note}>
        {warn ? <TriangleAlert aria-hidden /> : <Info aria-hidden />}
        <p>{inline(warn ? block.warn : block.note)}</p>
      </div>
    );
  }
  if ("code" in block) return <CopyCode code={block.code} />;
  if ("rows" in block)
    return (
      <div className="doc-table" data-columns={block.head.length}>
        <table>
          <thead>
            <tr>
              {block.head.map((h, i) => (
                <th key={i} scope="col">
                  {inline(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c}>{inline(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  const img = SHOTS[block.shot][locale];
  return (
    <figure className="doc-shot">
      <a href={img.src}>
        <img className="develop" src={img.src} width={img.width} height={img.height} alt={block.caption} loading="lazy" decoding="async" />
      </a>
      <figcaption>{block.caption}</figcaption>
    </figure>
  );
}

export function Blocks({ body, locale, base }: { body: readonly Block[] } & Ctx) {
  return body.map((b, i) => <BlockView key={i} block={b} locale={locale} base={base} />);
}
