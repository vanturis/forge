import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import type { ServerEvent, Session, SessionEvent } from "@forge/protocol";
import { cardKey, useCardStore } from "@/stores/card-state";
import { useSessionEvents } from "@/stores/session-events";
import type * as NotificationsNs from "./notifications";
import { useUi } from "@/stores/ui";
import { useToasts } from "@/stores/toast";
import { keys } from "./queries";
import { createGitRefresher, evictSessionBuffers, startServerEvents } from "./server-events";
import { playSound } from "./sounds";

type NotificationsModule = typeof NotificationsNs;

let inChatWindow = false;
vi.mock("./sounds", () => ({ playSound: vi.fn() }));
vi.mock("./notifications", async (orig) => ({ ...(await orig<NotificationsModule>()), notifySession: vi.fn(async () => {}) }));
vi.mock("./chat-windows", () => ({ isChatWindow: () => inChatWindow, closeChatWindows: vi.fn() }));

function fakeSource() {
  const listeners = new Set<(e: ServerEvent) => void>();
  const status = new Set<(up: boolean) => void>();
  return {
    source: {
      subscribe: (l: (e: ServerEvent) => void) => {
        listeners.add(l);
        return () => void listeners.delete(l);
      },
      onStatus: (l: (up: boolean) => void) => {
        status.add(l);
        return () => void status.delete(l);
      },
    },
    emit: (e: ServerEvent) => listeners.forEach((l) => l(e)),
    setUp: (up: boolean) => status.forEach((l) => l(up)),
    listenerCount: () => listeners.size,
  };
}

const sessionEvent = (sessionId: string, seq: number, body: SessionEvent["body"]): ServerEvent =>
  ({ event: "session.event", payload: { sessionId, seq, ts: "2026-10-11T10:00:00.000Z", body } }) as ServerEvent;

const toolResult = { type: "tool.result", toolUseId: "t", isError: false, content: { text: "", truncated: false } } as SessionEvent["body"];

let qc: QueryClient;
let stop: (() => void) | null = null;

beforeEach(() => {
  qc = new QueryClient();
  useSessionEvents.setState({ buffers: {} });
  useToasts.setState({ toasts: [] });
  inChatWindow = false;
});
afterEach(() => {
  stop?.();
  stop = null;
  vi.useRealTimers();
});

describe("server event routing", () => {
  it.each(["claude", "codex", "antigravity"] as const)("refreshes the plan of %s when its turn ends", (agent) => {
    const f = fakeSource();
    stop = startServerEvents(qc, f.source);
    qc.setQueryData(keys.usage, {});
    qc.setQueryData(keys.providerUsage, []);
    f.emit({ event: "session.updated", payload: { id: "s1", projectId: "p1", status: "idle", agent } as Session });
    expect(qc.getQueryState(keys.usage)?.isInvalidated).toBe(agent === "claude");
    expect(qc.getQueryState(keys.providerUsage)?.isInvalidated).toBe(agent !== "claude");
  });

  it("puts session events into the buffer and session updates into the cache", () => {
    const f = fakeSource();
    stop = startServerEvents(qc, f.source);
    const invalidate = vi.spyOn(qc, "invalidateQueries");

    useSessionEvents.getState().open("s1");
    f.emit(sessionEvent("s1", 1, { type: "user.message", text: "Hallo" }));
    expect(useSessionEvents.getState().buffers.s1?.events.map((e) => e.seq)).toEqual([1]);

    const session = { id: "s1", projectId: "p1", status: "running" } as Session;
    f.emit({ event: "session.updated", payload: session } as ServerEvent);
    expect(qc.getQueryData(keys.session("s1"))).toBe(session);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.sessions("p1") });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.liveSessions });
  });

  it("moves an archived session out of the project list into its archive, and back", () => {
    const f = fakeSource();
    stop = startServerEvents(qc, f.source);
    const s = (id: string, updatedAt: string, archived = false) => ({ id, projectId: "p1", status: "stopped", live: false, updatedAt, archived }) as Session;
    qc.setQueryData(keys.sessions("p1"), { sessions: [s("s2", "2026-10-11T11:00:00Z"), s("s1", "2026-10-11T10:00:00Z")], external: [], archived: [] });
    const lists = () => {
      const l = qc.getQueryData<{ sessions: Session[]; archived: Session[] }>(keys.sessions("p1"))!;
      return { sessions: l.sessions.map((x) => x.id), archived: l.archived.map((x) => x.id) };
    };

    f.emit({ event: "session.updated", payload: s("s1", "2026-10-11T12:00:00Z", true) } as ServerEvent);
    expect(lists()).toEqual({ sessions: ["s2"], archived: ["s1"] });
    f.emit({ event: "session.updated", payload: s("s1", "2026-10-11T12:05:00Z") } as ServerEvent);
    expect(lists()).toEqual({ sessions: ["s1", "s2"], archived: [] });
  });

  it("stops routing after unsubscribing", () => {
    const f = fakeSource();
    startServerEvents(qc, f.source)();
    expect(f.listenerCount()).toBe(0);
    f.emit(sessionEvent("s9", 1, { type: "user.message", text: "x" }));
    expect(useSessionEvents.getState().buffers.s9).toBeUndefined();
  });

  it("refreshes git for every project, also when events of two projects come close together", () => {
    vi.useFakeTimers();
    const f = fakeSource();
    stop = startServerEvents(qc, f.source);
    qc.setQueryData(keys.session("a"), { id: "a", projectId: "pA" });
    qc.setQueryData(keys.session("b"), { id: "b", projectId: "pB" });
    const invalidate = vi.spyOn(qc, "invalidateQueries");

    f.emit(sessionEvent("a", 1, toolResult));
    vi.advanceTimersByTime(100);
    f.emit(sessionEvent("b", 1, toolResult));
    vi.advanceTimersByTime(400);

    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.git("pA") });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.git("pB") });
  });

  it("reloads everything after the sidecar came back", () => {
    const f = fakeSource();
    stop = startServerEvents(qc, f.source);
    useSessionEvents.getState().setHistory("s1", []);
    useSessionEvents.getState().apply({ sessionId: "s1", seq: 0, ts: "t", body: { type: "assistant.delta", messageId: "m", index: 0, text: "Hal" } });
    const invalidate = vi.spyOn(qc, "invalidateQueries");

    f.setUp(true);
    expect(invalidate).not.toHaveBeenCalled();
    f.setUp(false);
    f.setUp(true);

    expect(invalidate).toHaveBeenCalledWith();
    expect(useSessionEvents.getState().buffers.s1).toMatchObject({ loaded: false, streaming: {} });
  });

  it("shows toasts in the main window only", () => {
    const models = { event: "runtime.models", payload: { added: [{ displayName: "Opus" }] } } as ServerEvent;
    const update = { event: "claude.setup", payload: { task: "update", phase: "error", message: null } } as ServerEvent;
    const f = fakeSource();
    stop = startServerEvents(qc, f.source);

    inChatWindow = true;
    f.emit(models);
    f.emit(update);
    expect(useToasts.getState().toasts).toEqual([]);

    inChatWindow = false;
    f.emit(models);
    f.emit(update);
    expect(useToasts.getState().toasts.map((t) => t.title)).toEqual(["Neues Modell verfügbar", "Update fehlgeschlagen"]);
  });

  it("leaves the result of the update at FORGE's start to its own screen", () => {
    const setup = (phase: string) => ({ event: "claude.setup", payload: { task: "update", phase, message: null } }) as ServerEvent;
    const atStart = (phase: string) => ({ event: "startUpdate.changed", payload: { phase: "running", skippable: false, items: [{ agent: "claude", phase, installed: "2.1.100", previous: null, latest: "2.1.105", message: null, line: null, required: true }] } }) as ServerEvent;
    const f = fakeSource();
    stop = startServerEvents(qc, f.source);

    f.emit(atStart("updating"));
    expect(qc.getQueryData(keys.startUpdate)).toMatchObject({ items: [{ phase: "updating", latest: "2.1.105" }] });
    // The sidecar sends the end of the update first, then the end of the start update.
    f.emit(setup("error"));
    f.emit(atStart("failed"));
    expect(useToasts.getState().toasts).toEqual([]);

    // Skipped: an update that ends in the background reports like one started by hand.
    f.emit(atStart("skipped"));
    f.emit(setup("error"));
    expect(useToasts.getState().toasts.map((t) => t.title)).toEqual(["Update fehlgeschlagen"]);
  });

  it("signals a finished session from the main window only", () => {
    vi.mocked(playSound).mockClear();
    const f = fakeSource();
    stop = startServerEvents(qc, f.source);
    inChatWindow = true;
    f.emit({ event: "session.done", payload: { sessionId: "done-1" } } as ServerEvent);
    expect(playSound).not.toHaveBeenCalled();
    inChatWindow = false;
    f.emit({ event: "session.done", payload: { sessionId: "done-1" } } as ServerEvent);
    expect(playSound).toHaveBeenCalledWith("done");
  });

  it("reloads the dev tools of a changed project, for a worktree those of its project", () => {
    const f = fakeSource();
    stop = startServerEvents(qc, f.source);
    qc.setQueryData(keys.projects, [{ id: "wt", parentId: "p1" }]);
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    f.emit({ event: "project.updated", payload: { projectId: "p2" } });
    f.emit({ event: "project.updated", payload: { projectId: "wt" } });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.devTools("p2") });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.devTools("p1") });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: keys.devTools("wt") });
  });
});

describe("git refresher", () => {
  it("debounces per project", () => {
    vi.useFakeTimers();
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    const git = createGitRefresher(qc, 400);
    git.schedule("p1");
    vi.advanceTimersByTime(300);
    git.schedule("p1");
    vi.advanceTimersByTime(300);
    expect(invalidate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.git("p1") });
    expect(invalidate.mock.calls.filter(([f]) => JSON.stringify(f) === JSON.stringify({ queryKey: keys.git("p1") }))).toHaveLength(1);
  });

  it("tells read-only tools apart from tools that may change files", () => {
    const git = createGitRefresher(qc, 400);
    git.toolStarted("r1", "Read");
    git.toolStarted("e1", "Edit");
    expect(git.toolChangesFiles("r1")).toBe(false);
    expect(git.toolChangesFiles("e1")).toBe(true);
    expect(git.toolChangesFiles("unknown")).toBe(true);
  });
});

describe("buffer eviction", () => {
  it("keeps shown sessions and the most recently used others, those with one page", () => {
    vi.useFakeTimers();
    const st = useSessionEvents.getState();
    const long = Array.from({ length: 2_500 }, (_, i) => ({ sessionId: "x", seq: i + 1, ts: "", body: { type: "status", status: "idle", detail: null } })) as never;
    for (const [i, id] of ["shown", "old", "other", "recent"].entries()) {
      vi.setSystemTime(1_000 + i * 1_000);
      st.setHistory(id, id === "old" ? [] : long);
    }
    useUi.setState({ activeProjectId: "p1", activeSession: { p1: "shown", p2: "other" }, splitPanes: [] });

    useCardStore.getState().set(cardKey("old", "r1", "other"), "halb getippt");
    evictSessionBuffers(1);
    expect(useCardStore.getState().values.get(cardKey("old", "r1", "other"))).toBe("halb getippt");

    const { buffers } = useSessionEvents.getState();
    expect(Object.keys(buffers).sort()).toEqual(["recent", "shown"]);
    expect(buffers.shown!.events).toHaveLength(2_500);
    expect(buffers.recent).toMatchObject({ hasOlder: true, lastSeq: 2_500 });
    expect(buffers.recent!.events[0]!.seq).toBe(501);
  });

  it("keeps only the text being written of a session no chat has open", () => {
    const f = fakeSource();
    stop = startServerEvents(qc, f.source);
    const send = (seq: number, body: object) => f.emit({ event: "session.event", payload: { sessionId: "bg", seq, ts: "", body } } as unknown as ServerEvent);
    const buffer = () => useSessionEvents.getState().buffers.bg;
    send(1, { type: "tool.use", toolUseId: "t1", name: "Read", input: {} });
    expect(buffer()).toBeUndefined();
    send(0, { type: "assistant.delta", messageId: "m", index: 0, text: "Hal" });
    useSessionEvents.getState().flushDeltas();
    expect(buffer()).toMatchObject({ loaded: false, events: [], streaming: { "m:0": "Hal" } });
    // A chat opens in the middle of the message: the beginning is there, and events count from now on.
    useSessionEvents.getState().open("bg");
    send(0, { type: "assistant.delta", messageId: "m", index: 0, text: "lo" });
    useSessionEvents.getState().flushDeltas();
    expect(buffer()!.streaming).toEqual({ "m:0": "Hallo" });
    send(2, { type: "assistant.text", messageId: "m", index: 0, text: "Hallo" });
    expect(buffer()!.events.map((e) => e.seq)).toEqual([2]);
  });

  it("lets go of a background session once its message is complete", () => {
    const f = fakeSource();
    stop = startServerEvents(qc, f.source);
    f.emit({ event: "session.event", payload: { sessionId: "bg", seq: 0, ts: "", body: { type: "assistant.delta", messageId: "m", index: 0, text: "Hal" } } } as unknown as ServerEvent);
    f.emit({ event: "session.event", payload: { sessionId: "bg", seq: 1, ts: "", body: { type: "assistant.text", messageId: "m", index: 0, text: "Hallo" } } } as unknown as ServerEvent);
    expect(useSessionEvents.getState().buffers.bg).toBeUndefined();
  });
});
