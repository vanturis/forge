/** Other AI providers and their models named in a message: "mach das mit Codex", "Gemini Helium", "GPT-6.3-Astra". */
import type { AgentId } from "./providers.js";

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

/** The words people use for a provider. Not the vendors: "Google Analytics" is no job for Antigravity. */
const NAMES: Record<AgentId, readonly string[]> = {
  codex: ["codex", "chatgpt", "gpt"],
  antigravity: ["antigravity", "gemini"],
  claude: ["claude code", "claude"],
};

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
  return [...(/codex|gpt/i.test(text) ? (["codex"] as const) : []), ...(/antigravity|gemini/i.test(text) ? (["antigravity"] as const) : []), ...(/claude|opus|sonnet|haiku|fable/i.test(text) ? (["claude"] as const) : [])];
}

export function findProviderMentions(text: string, catalog: readonly ProviderCatalogEntry[]): ProviderMention[] {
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
    if (!hit) continue;
    out.push(hit);
    at = hit.end - 1;
    if (hit.model) continue;
    const bridge = BRIDGE.exec(text.slice(hit.end));
    if (!bridge) continue;
    const from = hit.end + bridge[0].length;
    const entry = catalog.find((c) => c.id === hit.provider)!;
    for (const s of shortNames(entry)) {
      const re = new RegExp(loose(s.parts), "iy");
      re.lastIndex = from;
      const m = re.exec(text);
      if (!m || !endsWell(text, from + m[0].length)) continue;
      out.push({ start: from, end: from + m[0].length, provider: hit.provider, model: s.model });
      at = from + m[0].length - 1;
      break;
    }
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
