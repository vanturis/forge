import { HOW_TO, PHRASES, STOPWORDS, SYNONYMS, TROUBLE } from "./words";

/**
 * The search of the docs, running in the browser over one small index per language. It takes what people really type:
 * questions, other words for the same thing, English for German, half words, compounds and typos.
 */

export interface SearchDoc {
  /** unique; the page and its sections are separate documents */
  key: string;
  slug: string;
  title: string;
  /** title of the page a section belongs to; empty for a page itself */
  page: string;
  keywords: string;
  text: string;
  hasSteps?: boolean;
}

export interface Piece {
  text: string;
  hit: boolean;
}

export interface SearchHit<D extends SearchDoc = SearchDoc> {
  doc: D;
  score: number;
  title: Piece[];
  snippet: Piece[];
}

export interface SearchResult<D extends SearchDoc = SearchDoc> {
  hits: SearchHit<D>[];
  /** the query as it was understood, when a word had to be corrected */
  corrected: string | null;
}

const FIELDS = { title: 10, keywords: 6, page: 4, text: 1.6 } as const;
type Field = keyof typeof FIELDS;

interface Indexed<D> {
  doc: D;
  /** per field: how often each word occurs */
  words: Record<Field, Map<string, number>>;
  titleWords: string[];
  /** folded title and keywords for whole phrases */
  phrase: string;
}

export interface SearchIndex<D extends SearchDoc = SearchDoc> {
  docs: Indexed<D>[];
  /** in how many documents a word occurs */
  df: Map<string, number>;
  /** words by their stem */
  stems: Map<string, string[]>;
  vocabulary: string[];
}

/** Lowercase without accents: "Überblick" is "uberblick", "groß" is "gross". */
export function fold(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ß/g, "ss");
}

export function tokenize(s: string): string[] {
  return fold(s).match(/[\p{L}\p{N}]+/gu) ?? [];
}

const SUFFIXES = ["ierungen", "ierung", "ationen", "ation", "ierten", "ierte", "ieren", "iert", "ungen", "ung", "ings", "ing", "ern", "ers", "est", "et", "er", "en", "em", "es", "ed", "e", "n", "s", "t"];

/** One form for the forms of a word, German and English: "eingerichtet", "einrichten", "Einrichtung" are "einricht". */
export function stem(word: string): string {
  if (word.length < 5 || /\d/.test(word)) return word;
  let w = word;
  // participles: geloscht, eingerichtet, abgelaufen
  const part = /^(ab|an|auf|aus|bei|ein|frei|her|hoch|mit|nach|um|vor|weg|weiter|zu|zuruck|zusammen)?ge(.{4,})(t|en)$/.exec(w);
  if (part) w = (part[1] ?? "") + part[2] + part[3];
  for (const s of SUFFIXES) {
    if (w.endsWith(s) && w.length - s.length >= 4) return w.slice(0, -s.length);
  }
  return w;
}

/** Edits between two words (swapped neighbours count once); stops counting above `max`. */
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2]! + 1);
      row.push(d);
      best = Math.min(best, d);
    }
    if (best > max) return max + 1;
    before = prev;
    prev = row;
  }
  return prev[b.length]!;
}

function count(text: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const w of tokenize(text)) m.set(w, (m.get(w) ?? 0) + 1);
  return m;
}

export function createIndex<D extends SearchDoc>(docs: readonly D[]): SearchIndex<D> {
  const df = new Map<string, number>();
  const stems = new Map<string, string[]>();
  const indexed = docs.map((doc): Indexed<D> => {
    const words = { title: count(doc.title), keywords: count(doc.keywords), page: count(doc.page), text: count(doc.text) };
    for (const w of new Set(Object.values(words).flatMap((m) => [...m.keys()]))) df.set(w, (df.get(w) ?? 0) + 1);
    return { doc, words, titleWords: tokenize(doc.title), phrase: ` ${tokenize(doc.title).join(" ")} | ${tokenize(doc.keywords).join(" ")} ` };
  });
  for (const w of df.keys()) {
    const s = stem(w);
    const list = stems.get(s);
    if (list) list.push(w);
    else stems.set(s, [w]);
  }
  return { docs: indexed, df, stems, vocabulary: [...df.keys()] };
}

/** Words of the index a typed word stands for, each with how sure that is (1: the word itself). */
type Matches = Map<string, number>;

function add(to: Matches, word: string, weight: number): void {
  if (weight > (to.get(word) ?? 0)) to.set(word, weight);
}

function sameWord(index: SearchIndex, word: string, weight: number, to: Matches): void {
  if (index.df.has(word)) add(to, word, weight);
  for (const w of index.stems.get(stem(word)) ?? []) add(to, w, weight * 0.92);
}

/** Known words by stem, so "konfigurierte" finds the synonyms of "konfigurieren". */
const SYNONYM_STEMS = new Map<string, string>();
for (const w of SYNONYMS.keys()) if (!SYNONYM_STEMS.has(stem(w))) SYNONYM_STEMS.set(stem(w), w);

function synonyms(index: SearchIndex, word: string, weight: number, to: Matches): void {
  const known = SYNONYMS.has(word) ? word : SYNONYM_STEMS.get(stem(word));
  if (!known) return;
  sameWord(index, known, weight, to);
  for (const s of SYNONYMS.get(known)!) sameWord(index, s, weight, to);
}

/** "telefonsteuerung" is "telefon" and "steuerung"; the parts have to be words of the docs or known synonyms. */
function compound(index: SearchIndex, word: string): string[] | null {
  const known = (w: string) => w.length >= 4 && (index.df.has(w) || index.stems.has(stem(w)) || SYNONYMS.has(w));
  for (let i = word.length - 4; i >= 4; i--) {
    const head = word.slice(0, i);
    const tail = word.slice(i);
    if (!known(tail)) continue;
    if (known(head)) return [head, tail];
    if (head.endsWith("s") && known(head.slice(0, -1))) return [head.slice(0, -1), tail];
  }
  return null;
}

/** Closest known words; the first letter is rarely wrong, so another one costs. */
function closest(index: SearchIndex, word: string, unfinished: boolean): string[] {
  const max = word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0;
  if (!max) return [];
  let best = max + 1;
  let found: string[] = [];
  const check = (candidate: string) => {
    if (candidate.length < 4 || /\d/.test(candidate)) return;
    let d = distance(word, candidate, max);
    if (unfinished && candidate.length > word.length) d = Math.min(d, distance(word, candidate.slice(0, word.length), max) + 0.5);
    if (candidate[0] !== word[0]) d += 0.5;
    if (d > max || d > best) return;
    if (d < best) found = [];
    best = d;
    found.push(candidate);
  };
  for (const w of index.vocabulary) check(w);
  for (const w of SYNONYMS.keys()) if (!index.df.has(w)) check(w);
  // the more common word first; it is also the one shown as the correction
  return found.sort((a, b) => (index.df.get(b) ?? 0) - (index.df.get(a) ?? 0)).slice(0, 4);
}

interface Understood {
  matches: Matches;
  /** what the word was taken for, when it had to be corrected */
  corrected: string | null;
}

function understand(index: SearchIndex, word: string, last: boolean): Understood {
  const matches: Matches = new Map();
  const direct = (w: string) => {
    sameWord(index, w, 1, matches);
    synonyms(index, w, 0.6, matches);
    if (w.length >= 2) {
      for (const v of index.vocabulary) {
        if (v.length <= w.length) continue;
        // Half a word is common while typing, and German puts words together: "profil" is in "rechteprofil".
        if (v.startsWith(w)) add(matches, v, (last ? 0.8 : 0.65) * Math.max(0.5, w.length / v.length));
        else if (w.length >= 4 && v.endsWith(w)) add(matches, v, 0.5);
        // inside a word only longer ones: "call" is no part of "automatically"
        else if (w.length >= 5 && v.includes(w)) add(matches, v, 0.45);
      }
    }
  };
  direct(word);
  // "ueberblick" for "Überblick"
  const plain = word.replace(/([aou])e/g, "$1");
  if (!matches.size && plain !== word) direct(plain);
  if (matches.size) return { matches, corrected: null };

  const parts = word.length >= 8 ? compound(index, word) : null;
  if (parts) {
    for (const p of parts) {
      sameWord(index, p, 0.7, matches);
      synonyms(index, p, 0.5, matches);
    }
    if (matches.size) return { matches, corrected: null };
  }

  const near = closest(index, word, last);
  for (const w of near) {
    sameWord(index, w, 0.7, matches);
    synonyms(index, w, 0.45, matches);
  }
  return { matches, corrected: near[0] ?? null };
}

/** Marks the words a query found, for the title and the lines below it. */
function mark(text: string, hit: (word: string) => boolean): Piece[] {
  const out: Piece[] = [];
  for (const part of text.split(/([\p{L}\p{N}]+)/u)) {
    if (!part) continue;
    const on = /[\p{L}\p{N}]/u.test(part) && hit(fold(part));
    const prev = out.at(-1);
    if (prev && prev.hit === on) prev.text += part;
    else out.push({ text: part, hit: on });
  }
  return out;
}

const SNIPPET = 150;

/** The part of the text where the words found stand closest together; without one its beginning. */
function snippet(text: string, weight: (word: string) => number): string {
  if (text.length <= SNIPPET) return text;
  const words = [...text.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ at: m.index, end: m.index + m[0].length, word: fold(m[0]) })).map((w) => ({ ...w, weight: weight(w.word) }));
  let best = { score: 0, at: 0 };
  for (let i = 0; i < words.length; i++) {
    if (!words[i]!.weight) continue;
    const seen = new Set<string>();
    let score = 0;
    for (let j = i; j < words.length && words[j]!.end - words[i]!.at < SNIPPET - 30; j++) {
      const w = words[j]!;
      if (!w.weight || seen.has(w.word)) continue;
      seen.add(w.word);
      score += w.weight;
    }
    if (score > best.score) best = { score, at: words[i]!.at };
  }
  // start at the sentence when it begins shortly before, else at a word
  const before = text.slice(0, best.at);
  const sentence = Math.max(before.lastIndexOf(". "), before.lastIndexOf(": "), before.lastIndexOf("? ")) + 2;
  let from = sentence >= 2 && best.at - sentence < 70 ? sentence : Math.max(0, best.at - 40);
  if (best.at <= 70 && sentence < 2) from = 0;
  if (from > 0 && from !== sentence) from = text.indexOf(" ", from) + 1;
  let to = Math.min(text.length, from + SNIPPET);
  if (to < text.length) to = Math.max(text.lastIndexOf(" ", to), from + 1);
  return `${from > 0 ? "… " : ""}${text.slice(from, to).trim()}${to < text.length ? " …" : ""}`;
}

/** At most this many sections of one page, so a page about the topic does not push out the others. */
const PER_PAGE = 4;

export function search<D extends SearchDoc>(index: SearchIndex<D>, query: string, limit = 12): SearchResult<D> {
  let folded = fold(query);
  for (const [from, to] of PHRASES) folded = folded.replace(from, to);
  const all = tokenize(folded);
  if (!all.length) return { hits: [], corrected: null };
  const meaningful = all.filter((w) => !STOPWORDS.has(w));
  const words = [...new Set(meaningful.length ? meaningful : all)];
  // While typing, the last word is unfinished until a space follows.
  const typing = /[\p{L}\p{N}]$/u.test(query);
  const understood = words.map((w, i) => understand(index, w, typing && i === words.length - 1));

  const n = index.docs.length;
  const idf = (w: string) => Math.log(1 + n / (index.df.get(w) ?? n));
  const trouble = TROUBLE.test(folded);
  const howTo = HOW_TO.test(folded);
  const phrase = words.join(" ");

  const scored: { entry: Indexed<D>; score: number }[] = [];
  for (const entry of index.docs) {
    let sum = 0;
    let found = 0;
    const inTitle = new Set<string>();
    for (const { matches } of understood) {
      const fields: Record<Field, number> = { title: 0, keywords: 0, page: 0, text: 0 };
      let sure = 0;
      for (const [w, weight] of matches) {
        for (const f of Object.keys(FIELDS) as Field[]) {
          const times = entry.words[f].get(w);
          if (!times) continue;
          const tf = f === "text" ? 1 + Math.log(times) : 1;
          fields[f] = Math.max(fields[f], FIELDS[f] * tf * weight * idf(w));
          sure = Math.max(sure, weight);
          if (f === "title") inTitle.add(w);
        }
      }
      const total = fields.title + fields.keywords + fields.page + fields.text;
      if (total) found += Math.min(1, 0.4 + sure);
      sum += total;
    }
    if (!sum) continue;
    let score = sum * (found / words.length) ** 1.6;
    // a title that says just this
    score *= 1 + 0.5 * (inTitle.size / Math.max(1, entry.titleWords.length));
    if (words.length > 1 && entry.phrase.includes(` ${phrase} `)) score *= 1.4;
    if (words.length === 1 && entry.titleWords.length === 1 && entry.titleWords[0] === words[0]) score *= 1.5;
    if (trouble && entry.doc.slug === "troubleshooting") score *= 1.5;
    if (howTo && entry.doc.hasSteps) score *= 1.15;
    scored.push({ entry, score });
  }
  scored.sort((a, b) => b.score - a.score);

  const top = scored[0]?.score ?? 0;
  const perPage = new Map<string, number>();
  const picked = scored.filter(({ entry, score }) => {
    if (score < top * 0.12) return false;
    const seen = perPage.get(entry.doc.slug) ?? 0;
    perPage.set(entry.doc.slug, seen + 1);
    return seen < PER_PAGE;
  });

  // Words found by a typed one; short ones only as they are, or "in" would light up everywhere.
  const lit = new Map<string, number>();
  for (const { matches } of understood) for (const [w, weight] of matches) if (weight >= 0.4) lit.set(w, Math.max(lit.get(w) ?? 0, weight * idf(w)));
  const hits = picked.slice(0, limit).map(({ entry, score }): SearchHit<D> => ({
    doc: entry.doc,
    score,
    title: mark(entry.doc.title, (w) => lit.has(w)),
    snippet: mark(snippet(entry.doc.text, (w) => lit.get(w) ?? 0), (w) => lit.has(w)),
  }));

  const wasCorrected = understood.some((u) => u.corrected);
  return { hits, corrected: wasCorrected && hits.length ? words.map((w, i) => understood[i]!.corrected ?? w).join(" ") : null };
}
