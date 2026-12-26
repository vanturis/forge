import { isTmpChat, type KnowledgeEntry, type KnowledgeMissingRef, type Project } from "@forge/protocol";
import { tr } from "../i18n/index.js";
import type { KnowledgeStore } from "./knowledge.js";

/** So often a project is looked at while sessions work in it. The look itself costs no tokens, a correction does. */
const EVERY_MS = 20 * 60_000;
/** After a correction failed (nobody signed in, limit reached) FORGE leaves it for longer. */
const PAUSE_MS = 2 * 60 * 60_000;
/** Entries corrected in one go; the others wait for the next look. */
const PER_LOOK = 5;
/** A correction changes references. A text that comes back much shorter has lost something else. */
const MIN_KEPT = 0.6;

export interface KnowledgeFix {
  title: string;
  summary: string;
  tags: string[];
  content: string;
}

export interface KnowledgeCareDeps {
  store: Pick<KnowledgeStore, "staleness" | "fixContext" | "save" | "markChecked">;
  enabled(): boolean;
  /** the project of a session; null when it is gone */
  project(sessionId: string): Project | null;
  /** another session is in the middle of its work: what is missing now may be back in a minute */
  busy(projectId: string): boolean;
  fix(projectId: string, ctx: { entry: KnowledgeEntry; missing: KnowledgeMissingRef[]; details: string }): Promise<KnowledgeFix>;
  /** what was done, for the chat (`message`, one line per entry) and for the AI's next message */
  report(sessionId: string, message: string, ids: string[]): void;
  now?(): number;
}

/**
 * Looks now and then, after a turn, whether the project knowledge names files and code that are gone, and has
 * those entries corrected. The chat shows what changed. The small task runs with whoever does them for the user
 * (small-tasks.ts), so it is the same in sessions of every provider.
 */
export class KnowledgeCare {
  private readonly next = new Map<string, number>();
  private readonly running = new Set<string>();

  constructor(private readonly d: KnowledgeCareDeps) {}

  private now() {
    return this.d.now?.() ?? Date.now();
  }

  async turnDone(sessionId: string): Promise<void> {
    if (!this.d.enabled()) return;
    const project = this.d.project(sessionId);
    // An agent's worktree holds another state of the code than the knowledge describes; it counts once it is merged.
    if (!project?.exists || project.parentId || isTmpChat(project)) return;
    const id = project.id;
    if (this.running.has(id) || this.now() < (this.next.get(id) ?? 0) || this.d.busy(id)) return;
    this.running.add(id);
    this.next.set(id, this.now() + EVERY_MS);
    try {
      await this.look(sessionId, id);
    } catch {
      this.next.set(id, this.now() + PAUSE_MS);
    } finally {
      this.running.delete(id);
    }
  }

  private async look(sessionId: string, projectId: string) {
    const stale = (await this.d.store.staleness(projectId)).entries.filter((e) => e.missing.length).slice(0, PER_LOOK);
    const m = tr().core.knowledge;
    const lines: string[] = [];
    const ids: string[] = [];
    let failure: unknown = null;
    for (const { id } of stale) {
      try {
        const ctx = await this.d.store.fixContext(projectId, id);
        const fixed = await this.d.fix(projectId, ctx);
        if (fixed.content.length < ctx.entry.content.length * MIN_KEPT) throw new Error("too short");
        await this.d.store.save(projectId, { id, title: fixed.title, summary: fixed.summary, tags: fixed.tags, content: fixed.content });
        const left = (await this.d.store.staleness(projectId, { ids: [id] })).entries[0]?.missing.map((r) => r.ref) ?? [];
        // Kept on purpose with everything FORGE knows about it at hand: a name of the past, a file elsewhere.
        if (left.length) await this.d.store.markChecked(projectId, id);
        const gone = ctx.missing.map((r) => r.ref).filter((r) => !left.includes(r));
        lines.push(gone.length ? m.careFixed(fixed.title, gone.join(", ")) : m.careChecked(fixed.title, left.join(", ")));
        ids.push(id);
      } catch (e) {
        failure = e;
        break;
      }
    }
    if (ids.length) this.d.report(sessionId, lines.join("\n"), ids);
    if (failure) throw failure;
  }
}
