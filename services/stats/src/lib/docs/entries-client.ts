import type { Block } from "@/content/docs/types";
import type { SearchDoc } from "./search";
import { plainText } from "./text";

/** What the browser loads for the search (app/api/docs): the texts of one language; the words are counted there. */
export interface DocEntry {
  slug: string;
  /** null for the page itself */
  id: string | null;
  title: string;
  /** title of the page of a section, "" for a page itself */
  page: string;
  keywords: string;
  body: Block[];
}

export interface DocsIndex {
  entries: DocEntry[];
  /** pages shown before anything is typed */
  popular: string[];
}

export type DocSearchEntry = SearchDoc & { entry: DocEntry };

export function toSearchDocs(entries: readonly DocEntry[]): DocSearchEntry[] {
  return entries.map((entry) => ({
    entry,
    key: `${entry.slug}#${entry.id ?? ""}`,
    slug: entry.slug,
    title: entry.title,
    page: entry.page,
    keywords: entry.keywords,
    text: plainText(entry.body),
    hasSteps: entry.body.some((b) => typeof b !== "string" && "steps" in b),
  }));
}
