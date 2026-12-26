import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { KnowledgeEntry } from "@forge/protocol";
import type { GitEngine } from "../git/git.js";
import { extractRefs, hunksWith } from "./staleness.js";

/** What the AI gets to see of the changes and of the code as it is now; together about 6,000 tokens. */
const DIFF_CHARS = 14_000;
const CODE_CHARS = 10_000;
const NAMES = 40;
/** Without a name of the entry in it, only a change of this size to a file it describes is worth a look. */
const BIG_CHANGE = 60;
/** Commits looked through for what changed last; older ones do not move an entry up any more. */
const LOG_COMMITS = 1500;

type Entry = Pick<KnowledgeEntry, "id" | "updatedAt" | "content">;

export interface DriftEvidence {
  files: string[];
  /** changes since the entry was right, only what touches it */
  diff: string;
  /** where the names of the entry stand in the code today */
  code: string;
}

interface Checked {
  /** the commit up to which the entry was compared */
  commit: string;
  /** the entry's date then: a newer one means somebody wrote it anew */
  updated: string;
}

/**
 * Finds entries whose code moved on: the files they name have commits since the entry was last known to be right.
 * That costs a few git calls. Only where a change touches what the entry talks about does the AI compare the two.
 */
export class DriftChecker {
  private state: Record<string, Record<string, Checked>> | null = null;

  constructor(
    private readonly git: Pick<GitEngine, "exec">,
    private readonly stateFile: string | null = null,
  ) {}

  /** Entries with changed files, the latest change first. */
  async moved(root: string, entries: readonly Entry[]): Promise<Array<{ id: string; files: string[] }>> {
    const listed = await this.run(root, ["ls-files", "-z"]);
    const log = await this.run(root, ["log", "--relative", `-n${LOG_COMMITS}`, "--format=%x01%ct", "--name-only"]);
    if (listed === null || log === null) return [];
    const byBase = new Map<string, string[]>();
    for (const f of listed.split("\0")) if (f && !f.startsWith(".forge/")) byBase.set(base(f), [...(byBase.get(base(f)) ?? []), f]);
    const changed = new Map<string, number>();
    let at = 0;
    for (const line of log.split("\n")) {
      if (line.startsWith("\x01")) at = Number(line.slice(1)) * 1000;
      else if (line && !changed.has(line)) changed.set(line, at);
    }
    const out: Array<{ id: string; files: string[]; last: number }> = [];
    for (const e of entries) {
      const known = this.checked(root)[e.id];
      const since = known?.updated === e.updatedAt ? await this.time(root, known.commit) : Date.parse(e.updatedAt);
      const files = filesOf(e.content, byBase).filter((f) => (changed.get(f) ?? 0) > since);
      if (files.length) out.push({ id: e.id, files, last: Math.max(...files.map((f) => changed.get(f)!)) });
    }
    return out.sort((a, b) => b.last - a.last).map(({ id, files }) => ({ id, files }));
  }

  /** What changed around the statements of the entry; null when nothing of it touches them. */
  async evidence(root: string, entry: Entry, files: string[]): Promise<DriftEvidence | null> {
    const from = await this.since(root, entry);
    if (!from) return null;
    const patch = await this.run(root, ["diff", "--relative", "-U3", "--no-color", "-M", from, "HEAD", "--", ...files]);
    if (!patch) return null;
    const names = namesOf(entry.content);
    const parts: string[] = [];
    let left = DIFF_CHARS;
    for (const name of names) {
      if (left <= 0) break;
      const hunks = hunksWith(patch, name, Math.min(3000, left));
      // The same hunk may mention several names.
      if (!hunks || parts.some((p) => p.includes(hunks))) continue;
      parts.push(hunks);
      left -= hunks.length;
    }
    if (!parts.length) {
      if (patch.split("\n").filter((l) => /^[+-](?![+-])/.test(l)).length < BIG_CHANGE) return null;
      parts.push(patch.slice(0, DIFF_CHARS));
    }
    return { files, diff: parts.join("\n"), code: await this.today(root, names, files) };
  }

  /** The entry is right for the code as committed now. */
  async settle(root: string, entry: Pick<Entry, "id" | "updatedAt">) {
    const head = (await this.run(root, ["rev-parse", "HEAD"]))?.trim();
    if (!head) return;
    this.checked(root)[entry.id] = { commit: head, updated: entry.updatedAt };
    if (!this.stateFile) return;
    try {
      mkdirSync(path.dirname(this.stateFile), { recursive: true });
      writeFileSync(this.stateFile, JSON.stringify(this.state));
    } catch {
      /* looked at again after the next start */
    }
  }

  private async today(root: string, names: string[], files: string[]): Promise<string> {
    if (!names.length) return "";
    const found = await this.run(root, ["grep", "-I", "-F", "-w", "-n", "-A4", ...names.flatMap((n) => ["-e", n]), "HEAD", "--", ...files]);
    return places((found ?? "").replace(/^HEAD:/gm, ""), names);
  }

  /** The commit from which on changes count for the entry. */
  private async since(root: string, e: Entry): Promise<string | null> {
    const known = this.checked(root)[e.id];
    if (known?.updated === e.updatedAt && (await this.run(root, ["cat-file", "-e", `${known.commit}^{commit}`])) !== null) return known.commit;
    return (await this.run(root, ["rev-list", "-1", `--before=${e.updatedAt}`, "HEAD"]))?.trim() || null;
  }

  private async time(root: string, commit: string): Promise<number> {
    const t = await this.run(root, ["show", "-s", "--format=%ct", commit]);
    // The commit may be gone (rebase): then the date of the entry decides again.
    return t === null ? 0 : Number(t.trim()) * 1000;
  }

  private async run(root: string, args: string[]): Promise<string | null> {
    const r = await this.git.exec(root, args, undefined, 60_000).catch(() => null);
    return r && (r.code === 0 || (args[0] === "grep" && r.code === 1)) ? r.stdout : null;
  }

  private checked(root: string): Record<string, Checked> {
    if (!this.state) {
      this.state = {};
      try {
        if (this.stateFile) this.state = JSON.parse(readFileSync(this.stateFile, "utf8")) as Record<string, Record<string, Checked>>;
      } catch {
        /* first run or unreadable: start empty */
      }
    }
    return (this.state[root] ??= {});
  }
}

const DEFINES = /\b(?:const|let|function|class|interface|type|enum|fn|struct|def|export)\b/;
const PER_NAME = 2;

/** From everything grep found a few places per name, where it is defined before where it is used. */
function places(found: string, names: string[]): string {
  const groups = found.split(/^--$/m).map((g) => g.trim()).filter(Boolean);
  const sorted = [...groups.filter((g) => DEFINES.test(g.split("\n", 1)[0]!)), ...groups.filter((g) => !DEFINES.test(g.split("\n", 1)[0]!))];
  const left = new Map(names.map((n) => [n, PER_NAME]));
  const out: string[] = [];
  let chars = 0;
  for (const g of sorted) {
    const cut = g.slice(0, 900);
    const of = names.filter((n) => left.get(n)! > 0 && cut.includes(n));
    if (!of.length || chars + cut.length > CODE_CHARS) continue;
    for (const n of of) left.set(n, left.get(n)! - 1);
    out.push(cut);
    chars += cut.length;
  }
  return out.join("\n--\n");
}

const base = (f: string) => f.slice(f.lastIndexOf("/") + 1).toLowerCase();

/** The project's files an entry names, whole or by the end of their path; a name several files share says too little. */
function filesOf(content: string, byBase: Map<string, string[]>): string[] {
  const out = new Set<string>();
  for (const r of extractRefs(content)) {
    if (r.kind !== "path" || r.dir) continue;
    const p = r.lookup[0]!.toLowerCase();
    const hits = (byBase.get(base(p)) ?? []).filter((f) => f.toLowerCase() === p || f.toLowerCase().endsWith(`/${p}`));
    if (hits.length === 1) out.add(hits[0]!);
  }
  return [...out];
}

function namesOf(content: string): string[] {
  return [...new Set(extractRefs(content).flatMap((r) => (r.kind === "name" ? r.lookup.slice(-1) : [])))].slice(0, NAMES);
}
