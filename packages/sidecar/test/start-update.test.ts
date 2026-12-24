import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AGENT_IDS, type AgentId, type StartUpdate } from "@forge/protocol";
import { CHECK_LIMIT_MS, GIVE_UP_MS, QUICK_ANSWER_MS, SKIP_OFFER_MS, StartUpdateService, type UpdateTarget } from "../src/agents/start-update.js";

const deferred = <T>() => {
  let resolve!: (v: T) => void, reject!: (e: Error) => void;
  const promise = new Promise<T>((a, b) => ((resolve = a), (reject = b)));
  return { promise, resolve, reject };
};
const target = (agent: AgentId, patch: Partial<UpdateTarget> = {}): UpdateTarget => ({
  agent,
  present: () => true,
  required: () => true,
  check: async () => ({ installed: "1.0.0", latest: "1.0.0", available: false }),
  update: async () => ({ installed: "1.1.0" }),
  ...patch,
});
const waiting = { check: async () => ({ installed: "1.0.0", latest: "1.1.0", available: true }) };
const unsure = { check: async () => ({ installed: "1.0.0", latest: null, available: null }) };

function make(...targets: UpdateTarget[]) {
  const states: StartUpdate[] = [];
  const svc = new StartUpdateService({ targets, emit: (s) => states.push(s) });
  const phases = () => Object.fromEntries(svc.current().items.map((i) => [i.agent, i.phase]));
  return { svc, states, phases };
}
const opened = async (wait: Promise<void> | null) => {
  let done = !wait;
  void wait?.then(() => (done = true));
  await vi.advanceTimersByTimeAsync(0);
  return done;
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("updates of all programs at the start of FORGE", () => {
  it("runs the same way for every program there is, and says what came of each", async () => {
    const { svc, phases, states } = make(...AGENT_IDS.map((id, i) => target(id, i % 2 ? waiting : {})));
    await svc.run();
    expect(phases()).toEqual(Object.fromEntries(AGENT_IDS.map((id, i) => [id, i % 2 ? "updated" : "current"])));
    expect(svc.current().phase).toBe("done");
    expect(svc.current().items[1]).toMatchObject({ installed: "1.1.0", previous: "1.0.0" });
    // All of them are on the list from the first moment.
    expect(states[0]!.items.map((i) => i.agent)).toEqual([...AGENT_IDS]);
    await svc.run();
    expect(states.at(-1)!.phase).toBe("done");
  });

  it("holds back only the program that is being replaced", async () => {
    const update = deferred<{ installed: string }>();
    const { svc } = make(target("claude"), target("codex", { ...waiting, update: () => update.promise }));
    void svc.run();
    const claude = svc.wait("claude"), codex = svc.wait("codex");
    expect(await opened(claude)).toBe(true);
    expect(await opened(codex)).toBe(false);
    expect(svc.wait("claude")).toBeNull();
    expect(svc.wait("antigravity")).toBeNull();
    expect(svc.blocking()).toBe(true);
    update.resolve({ installed: "1.1.0" });
    expect(await opened(codex)).toBe(true);
    expect(svc.blocking()).toBe(false);
  });

  it("asks a program that cannot say it by running its updater", async () => {
    const { svc, phases, states } = make(target("antigravity", { ...unsure, update: async (line) => (line("already on the latest version"), { installed: "1.0.0" }) }));
    await svc.run();
    expect(phases()).toEqual({ antigravity: "current" });
    expect(states.map((s) => s.items[0]!.phase)).not.toContain("updating");

    const slow = deferred<{ installed: string }>();
    const second = make(target("antigravity", { ...unsure, update: () => slow.promise }));
    void second.svc.run();
    await vi.advanceTimersByTimeAsync(QUICK_ANSWER_MS);
    expect(second.phases()).toEqual({ antigravity: "updating" });
    slow.resolve({ installed: "1.1.0" });
    await vi.advanceTimersByTimeAsync(0);
    expect(second.phases()).toEqual({ antigravity: "updated" });
  });

  it("stops the user only for a failed update of a program in use", async () => {
    const fail = { ...waiting, update: async () => Promise.reject(new Error("kein Platz")) };
    const { svc, phases } = make(target("claude"), target("codex", fail));
    await svc.run();
    expect(svc.current()).toMatchObject({ phase: "failed", items: [{}, { phase: "failed", message: "kein Platz", installed: "1.0.0" }] });
    // Nothing is being replaced: a session may start.
    expect(svc.wait("codex")).toBeNull();
    svc.skip();
    expect(phases()).toEqual({ claude: "current", codex: "skipped" });
    const unused = make(target("codex", { ...fail, required: () => false }));
    await unused.svc.run();
    expect(unused.svc.current().phase).toBe("done");
    expect(unused.phases()).toEqual({ codex: "failed" });
  });

  it.each([
    ["nobody can be reached", { check: async () => ({ installed: "1.0.0", latest: null, available: false, error: "offline" }) }],
    ["the check fails", { check: async () => Promise.reject(new Error("x")) }],
    ["the check hangs", { check: () => new Promise<never>(() => {}) }],
    ["the updater of a program that cannot say it has no network", { ...unsure, update: async () => Promise.reject(new Error("offline")) }],
    ["the updater changed nothing", { ...waiting, update: async () => ({ installed: "1.0.0" }) }],
  ] as Array<[string, Partial<UpdateTarget>]>)("opens the app when %s", async (_what, patch) => {
    const { svc, phases } = make(target("codex", patch));
    void svc.run();
    await vi.advanceTimersByTimeAsync(CHECK_LIMIT_MS);
    expect(phases()).toEqual({ codex: "unknown" });
    expect(svc.current().phase).toBe("done");
  });

  it("tries only the failed ones again", async () => {
    let tries = 0;
    const claude = vi.fn(async () => ({ installed: "1.1.0" }));
    const { svc, phases } = make(target("claude", { ...waiting, update: claude }), target("codex", { ...waiting, update: async () => (++tries === 1 ? Promise.reject(new Error("x")) : { installed: "1.1.0" }) }));
    await svc.run();
    expect(svc.retry()).toMatchObject({ phase: "running" });
    await vi.advanceTimersByTimeAsync(0);
    expect(phases()).toEqual({ claude: "updated", codex: "updated" });
    expect(claude).toHaveBeenCalledTimes(1);
  });

  it("offers to go on after a minute, lets go by itself after five, and ignores what comes later", async () => {
    const update = deferred<{ installed: string }>();
    const updated = vi.fn();
    const { svc, phases } = make(target("codex", { ...waiting, update: () => update.promise, updated }));
    void svc.run();
    await vi.advanceTimersByTimeAsync(SKIP_OFFER_MS - 1);
    expect(svc.current().skippable).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(svc.current().skippable).toBe(true);
    const held = svc.wait("codex");
    await vi.advanceTimersByTimeAsync(GIVE_UP_MS);
    expect(phases()).toEqual({ codex: "skipped" });
    expect(await opened(held)).toBe(true);
    update.resolve({ installed: "1.1.0" });
    await vi.advanceTimersByTimeAsync(0);
    expect(phases()).toEqual({ codex: "skipped" });
    // The new version is there all the same, so what was known about the old one goes.
    expect(updated).toHaveBeenCalledTimes(1);
  });

  it("leaves out what is not installed", async () => {
    const { svc, states } = make(target("codex", { present: () => false }));
    await svc.run();
    expect(svc.current()).toEqual({ phase: "idle", items: [], skippable: false });
    expect(states).toEqual([]);
  });
});
