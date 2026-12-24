import type { AgentId, StartUpdate, StartUpdateItem } from "@forge/protocol";
import { compareVersions } from "../claude/update.js";
import { tr } from "../i18n/index.js";

/** The check of a program (its version and the newest one) may take this long; after it FORGE starts without its update. */
export const CHECK_LIMIT_MS = 4_000;
/** A program that only says "current" by running its updater: past this it is taken to be updating. */
export const QUICK_ANSWER_MS = 3_000;
/** Updates running this long offer going on without them. */
export const SKIP_OFFER_MS = 60_000;
/** After this long nothing waits for an update any more, also when nobody answers (phone, sessions coming back). */
export const GIVE_UP_MS = 5 * 60_000;

/** What the start update has to know about a program. Everything else is the same for all of them. */
export interface UpdateTarget {
  agent: AgentId;
  /** installed; one that is not does not appear */
  present(): boolean;
  /** in use, so a failed update is worth a question */
  required(): boolean;
  /** available null: neither the program nor its vendor says without updating, then its updater runs right away */
  check(): Promise<{ installed: string | null; latest: string | null; available: boolean | null; error?: string | null }>;
  /** runs the program's own updater; resolves with the version in place afterwards, throws with the reason */
  update(onLine: (line: string) => void): Promise<{ installed: string | null; cancelled?: boolean }>;
  /** a newer version is in place: what was remembered about the old one no longer holds */
  updated?(): void;
}

export interface StartUpdateDeps {
  targets: readonly UpdateTarget[];
  emit(s: StartUpdate): void;
  log?(m: string): void;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const running = (i: StartUpdateItem) => i.phase === "checking" || i.phase === "updating";

function within<T>(p: Promise<T>, limitMs: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), limitMs);
    timer.unref?.();
    const end = (v: T | null) => {
      clearTimeout(timer);
      resolve(v);
    };
    p.then(end, () => end(null));
  });
}

/**
 * Brings every installed program up to date when FORGE starts, all at once and all the same way. A session
 * started meanwhile would run a program that is being replaced, so it waits for its own (wait()); the window
 * shows all of them. Only an update known to be there can fail: a check that cannot reach anybody is no
 * reason to stop the user.
 */
export class StartUpdateService {
  private items: StartUpdateItem[] = [];
  private skippable = false;
  private readonly waiters: Array<{ agent: AgentId | null; done: () => void }> = [];
  private readonly timers = new Map<AgentId | "offer", ReturnType<typeof setTimeout>>();
  private ran = false;

  constructor(private readonly d: StartUpdateDeps) {}

  current(): StartUpdate {
    const phase = !this.items.length ? "idle" : this.items.some(running) ? "running" : this.items.some((i) => i.phase === "failed" && i.required) ? "failed" : "done";
    return { phase, items: this.items, skippable: phase === "running" && this.skippable };
  }

  /** A check or an update runs, of this program or of any. */
  blocking(agent: AgentId | null = null): boolean {
    return this.items.some((i) => running(i) && (agent === null || i.agent === agent));
  }

  /** Resolves once the program may start; null when it may right now. */
  wait(agent: AgentId): Promise<void> | null {
    if (!this.blocking(agent)) return null;
    return new Promise((done) => this.waiters.push({ agent, done }));
  }

  private item(agent: AgentId) {
    return this.items.find((i) => i.agent === agent);
  }

  private set(agent: AgentId, patch: Partial<StartUpdateItem>) {
    this.items = this.items.map((i) => (i.agent === agent ? { ...i, ...patch } : i));
    if (!this.blocking(agent)) this.clearTimer(agent);
    if (!this.blocking()) this.clearTimer("offer");
    this.d.emit(this.current());
    for (let i = this.waiters.length - 1; i >= 0; i--) if (!this.blocking(this.waiters[i]!.agent)) this.waiters.splice(i, 1)[0]!.done();
  }

  private timer(key: AgentId | "offer", ms: number, run: () => void) {
    this.clearTimer(key);
    const t = setTimeout(run, ms);
    t.unref?.();
    this.timers.set(key, t);
  }

  private clearTimer(key: AgentId | "offer") {
    clearTimeout(this.timers.get(key));
    this.timers.delete(key);
  }

  /** Runs once, at the start of FORGE. Never throws. */
  async run(): Promise<void> {
    if (this.ran) return;
    this.ran = true;
    const targets = this.d.targets.filter((t) => t.present());
    this.items = targets.map((t) => ({ agent: t.agent, phase: "checking", installed: null, previous: null, latest: null, message: null, line: null, required: t.required() }));
    if (!targets.length) return;
    this.d.emit(this.current());
    this.offer();
    await Promise.all(targets.map((t) => this.one(t)));
  }

  private offer() {
    this.skippable = false;
    this.timer("offer", SKIP_OFFER_MS, () => {
      this.skippable = true;
      if (this.blocking()) this.d.emit(this.current());
    });
  }

  private async one(t: UpdateTarget): Promise<void> {
    const { agent } = t;
    // Skipped, or given up on, while something was awaited: what comes back late changes nothing here.
    const over = () => !this.blocking(agent);
    this.timer(agent, GIVE_UP_MS, () => this.set(agent, { phase: "skipped", line: null }));
    const info = await within(t.check(), CHECK_LIMIT_MS);
    if (over()) return;
    if (!info || info.error || !info.installed) return this.set(agent, { phase: "unknown", installed: info?.installed ?? null, latest: info?.latest ?? null, message: info?.error ?? null });
    const { installed: before, latest } = info;
    if (info.available === false) return this.set(agent, { phase: "current", installed: before, latest });
    const known = info.available === true;
    this.set(agent, { phase: known ? "updating" : "checking", installed: before, latest });
    if (known) this.d.log?.(`${agent} ${before} -> ${latest ?? "?"}: Update beim Start`);
    const slow = known ? undefined : setTimeout(() => !over() && this.set(agent, { phase: "updating" }), QUICK_ANSWER_MS);
    slow?.unref?.();
    try {
      const { installed, cancelled } = await t.update((line) => !over() && this.set(agent, { line: line.slice(0, 300) }));
      const newer = !!installed && compareVersions(installed, before) > 0;
      if (newer) t.updated?.();
      if (over()) return;
      if (cancelled) this.set(agent, { phase: "skipped", line: null });
      else if (newer) this.set(agent, { phase: "updated", installed, previous: before, line: null });
      else if (known) this.set(agent, { phase: "unknown", line: null, message: tr().core.providers.updateNoChange(before) });
      else this.set(agent, { phase: "current", installed: installed ?? before, line: null });
    } catch (e) {
      if (!over()) this.set(agent, { phase: known ? "failed" : "unknown", message: message(e), line: null });
    } finally {
      clearTimeout(slow);
    }
  }

  /** Runs the failed updates again. */
  retry(): StartUpdate {
    const failed = this.items.filter((i) => i.phase === "failed").map((i) => i.agent);
    if (!failed.length) return this.current();
    this.items = this.items.map((i) => (failed.includes(i.agent) ? { ...i, phase: "checking", message: null } : i));
    this.offer();
    this.d.emit(this.current());
    for (const t of this.d.targets) if (failed.includes(t.agent)) void this.one(t);
    return this.current();
  }

  /** Goes on without what is not done. An update that still runs is left to finish: ending it halfway helps nobody. */
  skip(): StartUpdate {
    for (const i of this.items) if (running(i) || i.phase === "failed") this.set(i.agent, { phase: "skipped", line: null });
    return this.current();
  }

  shutdown() {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
  }
}
