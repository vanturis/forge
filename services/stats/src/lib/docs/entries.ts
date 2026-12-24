import { DOC_ORDER, DOCS, POPULAR } from "@/content/docs";
import type { Locale } from "@/lib/i18n";
import type { DocEntry, DocsIndex } from "./entries-client";

/** Every page and section of one language, for the search. Server only: it holds all texts of both languages. */
export function docEntries(locale: Locale): DocEntry[] {
  return DOC_ORDER.flatMap((slug): DocEntry[] => {
    const doc = DOCS[slug];
    const page = doc[locale];
    return [
      { slug, id: null, title: page.title, page: "", keywords: page.keywords ?? "", body: [page.lead] },
      ...doc.sections.map((s) => ({ slug, id: s.id, title: s[locale].title, page: page.title, keywords: s[locale].keywords ?? "", body: s[locale].body })),
    ];
  });
}

export function docsIndex(locale: Locale): DocsIndex {
  return { entries: docEntries(locale), popular: [...POPULAR] };
}
