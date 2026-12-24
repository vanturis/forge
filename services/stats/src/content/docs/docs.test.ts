import { describe, expect, it } from "vitest";
import { LOCALES } from "@/lib/i18n";
import { blockTexts, parseInline, type Inline } from "@/lib/docs/text";
import { DOC_ORDER, DOCS, isDocSlug } from ".";
import type { Block } from "./types";

const kind = (b: Block) => (typeof b === "string" ? "text" : Object.keys(b)[0]);
const links = (pieces: Inline[]): string[] => pieces.flatMap((p) => (p.kind === "link" ? [p.href] : p.kind === "bold" ? links(p.children) : []));

describe("docs", () => {
  it("lists every page once in the menu", () => {
    expect([...DOC_ORDER].sort()).toEqual(Object.keys(DOCS).sort());
  });

  describe.each(DOC_ORDER)("%s", (slug) => {
    const doc = DOCS[slug];

    it("has the same blocks in both languages and unique anchors", () => {
      expect(new Set(doc.sections.map((s) => s.id)).size).toBe(doc.sections.length);
      for (const s of doc.sections) {
        expect(s.id).toMatch(/^[a-z0-9-]+$/);
        expect(s.en.body.map(kind), s.id).toEqual(s.de.body.map(kind));
        s.de.body.forEach((b, i) => expect(blockTexts(s.en.body[i]!).length, `${s.id} block ${i}`).toBe(blockTexts(b).length));
      }
    });

    it.each(LOCALES)("links only to what exists (%s)", (locale) => {
      const texts = doc.sections.flatMap((s) => s[locale].body.filter((b) => typeof b === "string" || !("code" in b)).flatMap(blockTexts));
      for (const href of texts.flatMap((t) => links(parseInline(t)))) {
        if (/^https:\/\//.test(href) || ["/download", "/stats", "/changelog", "/docs"].includes(href)) continue;
        const [page = "", id] = href.split("#");
        const target = page ? page : slug;
        expect(isDocSlug(target), href).toBe(true);
        if (id && isDocSlug(target)) expect(DOCS[target].sections.map((s) => s.id), href).toContain(id);
      }
    });

    it.each(LOCALES)("keeps the rules for texts (%s)", (locale) => {
      const texts = [doc[locale].title, doc[locale].lead, ...doc.sections.flatMap((s) => [s[locale].title, ...s[locale].body.flatMap(blockTexts)])];
      for (const t of texts) {
        expect(t).not.toMatch(/[–—]/);
        // markup left open or misspelled would show up as characters
        expect(JSON.stringify(parseInline(t).flatMap((p) => (p.kind === "text" ? [p.text] : []))), t).not.toMatch(/\*\*|\[\[|\]\(/);
      }
    });
  });
});
