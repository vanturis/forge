/** Other AI providers and their models named in a message: "mach das mit Codex", "Gemini Helium", "GPT-6.3-Astra". */
import { AGENT_IDS, type AgentId } from "./providers.js";

export interface ProviderCatalogEntry {
  id: AgentId;
  models: ReadonlyArray<{ value: string; label: string }>;
}

export interface ProviderMention {
  start: number;
  end: number;
  provider: AgentId;
  /** the model's value when this part of the text names a model */
  model: string | null;
}

/** A part of a text, `end` behind its last letter. */
export interface TextSpan {
  start: number;
  end: number;
}

/**
 * The words people use for a provider, with any separators between them ("Anti-Gravity", "ChatGPT"), and what
 * dictation makes of them. Not the vendors: "Google Analytics" is no job for Antigravity.
 */
const NAMES: Record<AgentId, readonly string[]> = {
  codex: ["codex", "kodex", "chat gpt", "chat gbt", "chat gtp", "gpt"],
  antigravity: ["anti gravity", "agy", "gemini", "jemini"],
  claude: ["claude code", "claude", "cloud code", "klaude", "klaud"],
};

/** Names of models that go without the provider's own: "mach das mit Opus". */
const MODEL_NAMES: Partial<Record<AgentId, readonly string[]>> = { claude: ["opus", "sonnet", "haiku", "fable"] };

/** Names long enough to be known with a slip of the keyboard, by what is no slip but another word. */
const TYPED: ReadonlyArray<{ provider: AgentId; name: string; slips: number; not: RegExp }> = [
  { provider: "antigravity", name: "antigravity", slips: 2, not: /^antigravit[aä]/ },
  { provider: "antigravity", name: "gemini", slips: 1, not: /^$/ },
  // "code", "codec" and "coder" are one letter away: without its x it is not meant.
  { provider: "codex", name: "codex", slips: 1, not: /^[^x]*$/ },
  { provider: "codex", name: "chatgpt", slips: 1, not: /^$/ },
  { provider: "claude", name: "claude", slips: 1, not: /^(?:clause|clade|claudi|claudel)$/ },
];
/** "helium" in "Gemini Helim"; shorter words are too close to others. */
const MODEL_WORD_MIN = 6;

/** Letters added, left out, swapped or mistyped between two words; counting stops above `max`. */
function slips(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      let n = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) n = Math.min(n, before[j - 2]! + 1);
      row.push(n);
    }
    before = last;
    last = row;
  }
  return last[b.length]!;
}

/** The same first letter, otherwise nearly the word: people slip inside a word, rarely at its start. */
const nearly = (typed: string, word: string, max: number) => typed[0] === word[0] && slips(typed, word, max) <= max;

const LETTERS = /\p{L}+/uy;
const SECOND = /[\s\-_]{1,2}(\p{L}+)/uy;

/** A provider's name with typing mistakes at `at`: "Antigravty", "Anti-Gravty", "Gemni", "codx". */
function typedNameAt(text: string, at: number): { provider: AgentId; end: number } | null {
  if (!/[acg]/i.test(text[at] ?? "")) return null;
  LETTERS.lastIndex = at;
  const first = LETTERS.exec(text)?.[0].toLowerCase();
  if (!first || first.length > 14) return null;
  const end = at + first.length;
  if (nearly(first, "anti", 1)) {
    SECOND.lastIndex = end;
    const second = SECOND.exec(text);
    if (second && nearly(second[1]!.toLowerCase(), "gravity", 1)) return { provider: "antigravity", end: end + second[0].length };
  }
  const hit = first.length > 3 && TYPED.find((n) => nearly(first, n.name, n.slips) && !n.not.test(first));
  return hit ? { provider: hit.provider, end } : null;
}

const BEFORE = /[\s([{<"'„“‚‘«»,;:@]/;
/** "codex.ts", "gpt-client" and "gemini/api" are names of files and packages. */
const GOES_ON = /[\p{L}\p{N}_\-/\\]/u;
const WORD = /[\p{L}\p{N}]/u;
/** Between a provider and the short name of its model: "Codex mit dem Modell Astra". */
const BRIDGE = /^(?:[\s,:(]+(?:mit|with|using|und|and|dem|the|modell|model|nutze?|use|als|as|in|auf|on))*[\s,:(]+/iu;

const endsWell = (text: string, end: number) => {
  const next = text[end];
  return next === undefined || !(GOES_ON.test(next) || (next === "." && WORD.test(text[end + 1] ?? "")));
};
const startsWell = (text: string, start: number) => start === 0 || BEFORE.test(text[start - 1]!);
const words = (label: string) => label.toLowerCase().split(/[\s\-_()]+/).filter(Boolean);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The words of a name with any separators between them: "GPT-6.3-Astra" is also "gpt 6.3 astra". */
const loose = (parts: string[]) => parts.map(escape).join("[\\s\\-_(]*") + "\\)?";

interface Pattern {
  re: RegExp;
  provider: AgentId;
  model: string | null;
  length: number;
}

/** Full names of all models, longest first, then the providers' own names. */
function patterns(catalog: readonly ProviderCatalogEntry[]): Pattern[] {
  const out: Pattern[] = [];
  for (const { id, models } of catalog) {
    const seen = new Set<string>();
    const add = (parts: string[], model: string | null) => {
      const key = parts.join(" ");
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push({ re: new RegExp(loose(parts), "iy"), provider: id, model, length: key.length });
    };
    for (const m of models) {
      add(words(m.label), m.value);
      add(words(m.value), m.value);
    }
    // "Gemini Helium" without its level is the first one listed, the vendor's own order.
    for (const m of models) if (/\([^)]*\)\s*$/.test(m.label)) add(words(m.label.replace(/\([^)]*\)\s*$/, "")), m.value);
    for (const n of NAMES[id]) add(words(n), null);
  }
  return out.sort((a, b) => b.length - a.length);
}

/** Short names of a provider's models, good only right after the provider: "Astra", "6.3", "Helium low". */
function shortNames(entry: ProviderCatalogEntry): Array<{ parts: string[]; model: string }> {
  const own = new Set(NAMES[entry.id].flatMap(words));
  const out: Array<{ parts: string[]; model: string }> = [];
  for (const m of entry.models) {
    const parts = words(m.label).filter((w) => !own.has(w));
    if (parts.length) out.push({ parts, model: m.value });
  }
  for (const m of entry.models) {
    for (const w of words(m.label)) if (!own.has(w) && w.length > 3 && !/^(?:high|xhigh|medium|low|auto|review)$/.test(w)) out.push({ parts: [w], model: m.value });
  }
  return out;
}

/**
 * Providers whose words are in the text at all, before their models are known: only these are looked up.
 * Whoever leads the session is no one to hand work to; the caller leaves it out.
 */
export function providersHinted(text: string): AgentId[] {
  const out = new Set<AgentId>(AGENT_IDS.filter((id) => HINTS[id].test(text)));
  if (out.size < TYPED_PROVIDERS) {
    for (const m of text.matchAll(/(?<!\p{L})[acg]\p{L}{2,13}(?!\p{L})/giu)) {
      const typed = typedNameAt(text, m.index);
      if (typed) out.add(typed.provider);
    }
  }
  return AGENT_IDS.filter((id) => out.has(id));
}

const HINTS = Object.fromEntries(AGENT_IDS.map((id) => [id, new RegExp(`(?<!\\p{L})(?:${[...NAMES[id], ...(MODEL_NAMES[id] ?? [])].map((n) => loose(words(n))).join("|")})`, "iu")])) as Record<AgentId, RegExp>;
const TYPED_PROVIDERS = new Set(TYPED.map((n) => n.provider)).size;

/** The model named at `from`, right behind its provider; first as it is written, then with a slip in a long word. */
function shortNameAt(text: string, from: number, entry: ProviderCatalogEntry): { end: number; model: string } | null {
  const names = shortNames(entry);
  for (const s of names) {
    const re = new RegExp(loose(s.parts), "iy");
    re.lastIndex = from;
    const m = re.exec(text);
    if (m && endsWell(text, from + m[0].length)) return { end: from + m[0].length, model: s.model };
  }
  for (const s of names) {
    if (!s.parts.some((p) => p.length >= MODEL_WORD_MIN)) continue;
    const re = /[\s\-_(]*([\p{L}\p{N}.]*[\p{L}\p{N}])/uy;
    re.lastIndex = from;
    const same = s.parts.every((p) => {
      const typed = re.exec(text)?.[1]?.toLowerCase();
      return !!typed && (typed === p || (p.length >= MODEL_WORD_MIN && /^\p{L}+$/u.test(p) && nearly(typed, p, 1)));
    });
    if (!same) continue;
    const end = re.lastIndex + (text[re.lastIndex] === ")" ? 1 : 0);
    if (endsWell(text, end)) return { end, model: s.model };
  }
  return null;
}

const touches = (a: TextSpan, b: TextSpan) => a.start < b.end && b.start < a.end;

/**
 * Carries marked parts of a text over a change of it (typing, pasting, dictation): what stands before or behind
 * the change moves along, what was changed itself is no longer marked. `byWord`: the same text edited in several
 * places at once; a word between them keeps its mark when it stands there as often as before.
 */
export function shiftSpans(before: string, after: string, spans: readonly TextSpan[], byWord = false): TextSpan[] {
  if (!spans.length || before === after) return [...spans];
  const max = Math.min(before.length, after.length);
  let head = 0;
  while (head < max && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < max - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  const by = after.length - before.length;
  return spans.flatMap((s) => {
    if (s.end <= head) return [s];
    if (s.start >= before.length - tail) return [{ start: s.start + by, end: s.end + by }];
    if (!byWord) return [];
    const word = before.slice(s.start, s.end);
    const was = placesOf(before, word);
    const now = placesOf(after, word);
    const start = was.length === now.length ? now[was.indexOf(s.start)] : undefined;
    return start === undefined ? [] : [{ start, end: start + word.length }];
  });
}

function placesOf(text: string, word: string): number[] {
  const out: number[] = [];
  if (word) for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + word.length)) out.push(at);
  return out;
}

/** `plain`: parts of the text the user took out, where a name is only a word. */
export function findProviderMentions(text: string, catalog: readonly ProviderCatalogEntry[], plain: readonly TextSpan[] = []): ProviderMention[] {
  if (!catalog.length || !providersHinted(text).length) return [];
  const all = patterns(catalog);
  const out: ProviderMention[] = [];
  for (let at = 0; at < text.length; at++) {
    if (!startsWell(text, at)) continue;
    let hit: ProviderMention | null = null;
    for (const p of all) {
      p.re.lastIndex = at;
      const m = p.re.exec(text);
      if (!m || !endsWell(text, at + m[0].length)) continue;
      hit = { start: text[at - 1] === "@" ? at - 1 : at, end: at + m[0].length, provider: p.provider, model: p.model };
      break;
    }
    if (!hit) {
      const typed = typedNameAt(text, at);
      if (typed && catalog.some((c) => c.id === typed.provider) && endsWell(text, typed.end)) hit = { start: text[at - 1] === "@" ? at - 1 : at, end: typed.end, provider: typed.provider, model: null };
    }
    if (!hit) continue;
    at = hit.end - 1;
    if (plain.some((p) => touches(p, hit))) continue;
    out.push(hit);
    if (hit.model) continue;
    const bridge = BRIDGE.exec(text.slice(hit.end));
    if (!bridge) continue;
    const from = hit.end + bridge[0].length;
    const entry = catalog.find((c) => c.id === hit.provider)!;
    const named = shortNameAt(text, from, entry);
    if (!named) continue;
    at = named.end - 1;
    const model = { start: from, end: named.end, provider: hit.provider, model: named.model };
    if (!plain.some((p) => touches(p, model))) out.push(model);
  }
  return out;
}

export interface ProviderChoice {
  provider: AgentId;
  model: string | null;
}

/** Each provider the text names once, with the first model named for it. */
export function providerChoices(mentions: readonly ProviderMention[]): ProviderChoice[] {
  const out = new Map<AgentId, ProviderChoice>();
  for (const m of mentions) {
    const cur = out.get(m.provider);
    if (!cur) out.set(m.provider, { provider: m.provider, model: m.model });
    else cur.model ??= m.model;
  }
  return [...out.values()];
}

/**
 * The provider name the caret stands right behind while no model is chosen for it yet, and what was
 * typed since: the moment to offer its models.
 */
export function modelQueryAt(text: string, caret: number, mentions: readonly ProviderMention[]): { provider: AgentId; start: number; query: string } | null {
  const named = mentions.filter((m) => m.end <= caret).at(-1);
  if (!named || named.model || providerChoices(mentions).find((c) => c.provider === named.provider)?.model) return null;
  const query = text.slice(named.end, caret);
  return /^(?: [\p{L}\p{N}.-]{0,20})?$/u.test(query) ? { provider: named.provider, start: named.end, query: query.trim() } : null;
}

export function matchModels<T extends { value: string; label: string }>(query: string, models: readonly T[], max = 8): T[] {
  const q = query.toLowerCase();
  return models.filter((m) => !q || m.label.toLowerCase().includes(q) || m.value.toLowerCase().includes(q)).slice(0, max);
}
