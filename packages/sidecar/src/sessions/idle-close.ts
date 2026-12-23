import os from "node:os";

/**
 * The idle time is compared with the wall clock on every check instead of one timer per session:
 * a timer does not count while Windows sleeps.
 */
export const IDLE_CHECK_MS = 60_000;

/** While the computer runs out of memory, idle processes (some 200 MB each, plus their MCP servers) go after this long. */
export const LOW_MEMORY_IDLE_MINUTES = 10;

/**
 * Whether little memory is left. Not on macOS: it fills free memory with caches on purpose, and what
 * it reports as free is always little.
 */
export function memoryIsLow(free = os.freemem(), total = os.totalmem(), platform: NodeJS.Platform = process.platform): boolean {
  return platform !== "darwin" && free < Math.max(total * 0.1, 1024 ** 3);
}

export interface IdleCloseHost {
  /** minutes without activity until the process ends; 0 never */
  minutes(): number;
  /** the computer is short of memory: idle processes end earlier */
  lowMemory?(): boolean;
  /** sessions with a running CLI process */
  liveIds(): string[];
  /** something still needs the process (a turn, an approval, background work, a planned continuation, a call) */
  inUse(sessionId: string): boolean;
  /** ends the process; the session stays and resumes with its next message */
  close(sessionId: string): void;
}

/** Ends the CLI processes of sessions nobody used for a while, like a restart of FORGE would. */
export class IdleClose {
  /** last activity per session with a running process */
  private readonly last = new Map<string, number>();
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly host: IdleCloseHost,
    private readonly now: () => number = Date.now,
  ) {}

  touch(sessionId: string) {
    this.last.set(sessionId, this.now());
  }

  start() {
    this.stop();
    this.timer = setInterval(() => this.check(), IDLE_CHECK_MS);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /**
   * Closes the sessions idle for longer than the setting; returns their ids. Runs synchronously, so a
   * message sent at the same moment either counts as use or finds the process closing and resumes.
   */
  check(): string[] {
    const live = new Set(this.host.liveIds());
    for (const id of this.last.keys()) if (!live.has(id)) this.last.delete(id);
    const set = this.host.minutes();
    if (!(set > 0)) return [];
    const minutes = set > LOW_MEMORY_IDLE_MINUTES && this.host.lowMemory?.() ? LOW_MEMORY_IDLE_MINUTES : set;
    const now = this.now();
    const closed: string[] = [];
    for (const id of live) {
      const since = this.last.get(id);
      // Work in progress counts as activity: the full idle time starts when it is over.
      if (since === undefined || this.host.inUse(id)) {
        this.last.set(id, now);
        continue;
      }
      if (now - since < minutes * 60_000) continue;
      this.last.delete(id);
      this.host.close(id);
      closed.push(id);
    }
    return closed;
  }
}
