/**
 * The documentation as data: every page holds German and English side by side, so a missing translation fails the
 * type check, and page and search read the same source.
 *
 * Inline markup in every text: **bold** (labels of the app), `code`, [[Ctrl+K]] (keys), [text](git#commit) (a page or
 * section of the docs), [text](/download) (a page of the site), [text](https://...).
 */

/** Screenshots of the app, one per language (assets/shots/docs-<name>-<lang>.webp, made by scripts/shots.mjs). */
export type Shot = "start" | "session" | "split" | "git" | "providers" | "design";

export type Block =
  /** a paragraph */
  | string
  /** numbered: one action per step */
  | { steps: string[] }
  | { list: string[] }
  /** good to know */
  | { note: string }
  /** a consequence to know before clicking */
  | { warn: string }
  /** something to copy: commands, files, prompts */
  | { code: string }
  | { head: string[]; rows: string[][] }
  | { shot: Shot; caption: string };

export interface SectionText {
  title: string;
  /**
   * What people type when they look for this: other names, questions, error messages. Never shown. Synonyms every page
   * shares (Handy, Smartphone) belong in lib/docs/words.ts.
   */
  keywords?: string;
  body: Block[];
}

export interface PageText {
  title: string;
  /** one sentence below the title, also the description for search engines */
  lead: string;
  keywords?: string;
}

export interface DocSection {
  /** the anchor, the same in both languages */
  id: string;
  de: SectionText;
  en: SectionText;
}

export interface DocPage {
  de: PageText;
  en: PageText;
  sections: DocSection[];
}

export const definePage = (page: DocPage): DocPage => page;
