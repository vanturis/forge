import { rm } from "node:fs/promises";
import path from "node:path";
import type { RewindResult } from "@forge/protocol";
import type { GitEngine } from "../git/git.js";
import type { Db } from "../persistence/db.js";
import { tr } from "../i18n/index.js";

/**
 * The files around each turn of a session Claude Code does not lead, as git trees without a commit. They
 * take the place of its file checkpoints: going back restores what changed during the turns since then,
 * and leaves alone what somebody changed between them.
 */
export class TurnSnapshots {
  private readonly taking = new Map<string, Promise<void>>();

  constructor(
    private readonly db: Db,
    private readonly git: Pick<GitEngine, "worktreeTree" | "treeChanges" | "treeStats" | "restoreFromTree">,
    /** git is switched on for the session's project */
    private readonly allowed: (sessionId: string) => boolean,
  ) {}

  /** One after the other per session: two at once would only read the same files twice. */
  private queue(sessionId: string, job: () => Promise<void>): Promise<void> {
    const p = (this.taking.get(sessionId) ?? Promise.resolve()).then(job).catch(() => {});
    this.taking.set(sessionId, p);
    void p.then(() => {
      if (this.taking.get(sessionId) === p) this.taking.delete(sessionId);
    });
    return p;
  }

  /** Before the turn the message starts. Without git, or outside a repository, there is nothing to go back to. */
  begin(sessionId: string, uuid: string, cwd: string): Promise<void> {
    if (!this.allowed(sessionId)) return Promise.resolve();
    return this.queue(sessionId, async () => this.db.addTurnSnapshot(sessionId, uuid, await this.git.worktreeTree(cwd)));
  }

  end(sessionId: string, uuid: string, cwd: string): Promise<void> {
    if (!this.allowed(sessionId)) return Promise.resolve();
    return this.queue(sessionId, async () => this.db.endTurnSnapshot(sessionId, uuid, await this.git.worktreeTree(cwd)));
  }

  async rewind(sessionId: string, uuid: string, cwd: string, dryRun: boolean): Promise<RewindResult> {
    const none = (error: string): RewindResult => ({ canRewind: false, error, filesChanged: [], insertions: 0, deletions: 0 });
    const m = tr().core.providers;
    if (!this.allowed(sessionId)) return none(m.rewindNeedsGit);
    await this.taking.get(sessionId);
    const turns = this.db.turnSnapshotsFrom(sessionId, uuid);
    const target = turns[0]?.before;
    if (!target) return none(m.rewindUnknown);
    const now = await this.git.worktreeTree(cwd);
    const touched = new Set<string>();
    // A turn without its end was cut off (FORGE quit): everything since then counts as its work.
    for (const [i, t] of turns.entries()) for (const f of await this.git.treeChanges(cwd, t.before, t.after ?? turns[i + 1]?.before ?? now)) touched.add(f);
    // From now to then: what the user sees disappear counts as deleted.
    const stats = (await this.git.treeStats(cwd, target, now)).filter((s) => touched.has(s.path));
    if (!stats.length) return none(m.rewindNothing);
    const files = stats.map((s) => s.path);
    if (!dryRun) {
      const { missing } = await this.git.restoreFromTree(cwd, target, files);
      await Promise.all(missing.map((f) => rm(path.join(cwd, f), { force: true })));
    }
    const sum = (k: "additions" | "deletions") => stats.reduce((n, s) => n + (s[k] ?? 0), 0);
    return { canRewind: true, error: null, filesChanged: files.map((f) => path.join(cwd, f)), insertions: sum("additions"), deletions: sum("deletions") };
  }
}
