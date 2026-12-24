import type { Block } from "@/content/docs/types";

/** Inline markup of the docs (content/docs/types.ts), as pieces a component can render. */
export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; children: Inline[] }
  | { kind: "code"; text: string }
  | { kind: "keys"; keys: string[] }
  | { kind: "link"; href: string; children: Inline[] };

const MARKUP = /\*\*(.+?)\*\*|`([^`]+)`|\[\[(.+?)\]\]|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  for (const m of text.matchAll(MARKUP)) {
    if (m.index > at) out.push({ kind: "text", text: text.slice(at, m.index) });
    if (m[1] !== undefined) out.push({ kind: "bold", children: parseInline(m[1]) });
    else if (m[2] !== undefined) out.push({ kind: "code", text: m[2] });
    // "Strg++" is Strg and the plus key
    else if (m[3] !== undefined) out.push({ kind: "keys", keys: m[3].split(/\+(?=.)/) });
    else out.push({ kind: "link", href: m[5]!, children: parseInline(m[4]!) });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ kind: "text", text: text.slice(at) });
  return out;
}

export function plain(text: string): string {
  return parseInline(text)
    .map((p): string => {
      if (p.kind === "keys") return p.keys.join("+");
      if (p.kind === "bold" || p.kind === "link") return p.children.map((c) => ("text" in c ? c.text : c.kind === "keys" ? c.keys.join("+") : "")).join("");
      return p.text;
    })
    .join("");
}

/** Every text of a block with its markup, for the search, the descriptions and the checks. */
export function blockTexts(block: Block): string[] {
  if (typeof block === "string") return [block];
  if ("steps" in block) return block.steps;
  if ("list" in block) return block.list;
  if ("note" in block) return [block.note];
  if ("warn" in block) return [block.warn];
  if ("code" in block) return [block.code];
  if ("rows" in block) return block.rows.map((r) => r.join(": "));
  return [block.caption];
}

/** The words of a section without markup, sentence after sentence. */
export function plainText(body: readonly Block[]): string {
  return body
    .flatMap((b) => (typeof b !== "string" && "code" in b ? [b.code] : blockTexts(b).map(plain)))
    .map((s) => s.replace(/\s+/g, " ").trim())
    .map((s) => (/[.:!?]$/.test(s) ? s : `${s}.`))
    .join(" ");
}
