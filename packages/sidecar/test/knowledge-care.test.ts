import { describe, expect, it, vi } from "vitest";
import type { Project } from "@forge/protocol";
import { KnowledgeCare, type KnowledgeCareDeps } from "../src/knowledge/care.js";

function setup(over: Partial<KnowledgeCareDeps> = {}) {
  const missing: Record<string, string[]> = { app: ["stopApp"], alt: ["src/old.ts"] };
  const texts: Record<string, string> = { app: "Beenden mit `stopApp`.", alt: "Früher in `src/old.ts`." };
  const report = vi.fn();
  const fix = vi.fn(async (_p: string, ctx: { entry: { id: string; title: string } }) => {
    if (ctx.entry.id === "app") missing.app = [];
    return { title: ctx.entry.title, summary: "s", tags: [], content: ctx.entry.id === "app" ? "Beenden mit `endApp`." : texts.alt! };
  });
  const state = { now: 0, busy: false, project: { id: "p1", exists: true, parentId: null, tags: [] } as unknown as Project };
  const refs = (id: string) => ({ id, checked: 1, missing: missing[id]!.map((ref) => ({ ref, kind: "name" as const, hint: null })) });
  const care = new KnowledgeCare({
    store: {
      staleness: vi.fn(async (_p, o) => ({ git: true, entries: (o?.ids ?? Object.keys(missing)).map(refs) })),
      fixContext: async (_p: string, id: string) => ({ entry: { id, title: id, content: texts[id]! } as never, missing: refs(id).missing as never, details: "" }),
      save: async (_p: string, i: { id: string | null; content: string }) => ((texts[i.id!] = i.content), {} as never),
      markChecked: async (_p: string, id: string) => ((missing[id] = []), { verified: [] }),
    } as unknown as KnowledgeCareDeps["store"],
    enabled: () => true,
    project: () => state.project,
    busy: () => state.busy,
    fix: fix as never,
    report,
    now: () => state.now,
    ...over,
  });
  return { care, report, fix, texts, state };
}

describe("KnowledgeCare", () => {
  it("corrects entries that point nowhere, ticks off what stays on purpose, and tells the chat", async () => {
    const { care, report, fix, texts, state } = setup();
    await care.turnDone("s1");
    expect(texts.app).toBe("Beenden mit `endApp`.");
    expect(report).toHaveBeenCalledExactlyOnceWith("s1", "app: nicht mehr vorhanden war stopApp\nalt: geprüft, src/old.ts bleibt stehen", ["app", "alt"]);
    state.now = 60 * 60_000;
    await care.turnDone("s1");
    expect(fix).toHaveBeenCalledTimes(2);
    expect(report).toHaveBeenCalledOnce();
  });

  it("looks only now and then, not in agents and not while others work", async () => {
    const { care, state, report } = setup();
    state.busy = true;
    await care.turnDone("s1");
    state.busy = false;
    state.project = { ...state.project, parentId: "root" };
    await care.turnDone("s1");
    expect(report).not.toHaveBeenCalled();
    const off = setup({ enabled: () => false });
    await off.care.turnDone("s1");
    expect(off.fix).not.toHaveBeenCalled();
  });

  it("keeps an entry whose correction lost half of it, and leaves it for a while", async () => {
    const fix = vi.fn(async () => ({ title: "app", summary: "s", tags: [], content: "kurz" }));
    const { care, texts, report, state } = setup({ fix });
    await care.turnDone("s1");
    expect(texts.app).toBe("Beenden mit `stopApp`.");
    expect(report).not.toHaveBeenCalled();
    state.now = 30 * 60_000;
    await care.turnDone("s1");
    expect(fix).toHaveBeenCalledOnce();
  });
});
