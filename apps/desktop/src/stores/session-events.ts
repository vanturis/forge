import { create } from "zustand";
import type { SessionEvent } from "@forge/protocol";
import { useCardStore } from "./card-state";

/** Page size of sessions.events; mirrors HISTORY_PAGE_LIMIT in the sidecar. */
export const EVENT_PAGE_SIZE = 2_000;

/**
 * Whether persisted events older than this page exist. A short page is the whole rest of the log;
 * seqs start at 1 and have no gaps, so a full page starting at 1 is complete as well.
 */
export function pageHasOlder(page: readonly SessionEvent[]): boolean {
  return page.length >= EVENT_PAGE_SIZE && page[0]!.seq > 1;
}

function mergeBySeq(a: readonly SessionEvent[], b: readonly SessionEvent[]): SessionEvent[] {
  const bySeq = new Map<number, SessionEvent>();
  for (const e of a) bySeq.set(e.seq, e);
  for (const e of b) bySeq.set(e.seq, e);
  return [...bySeq.values()].sort((x, y) => x.seq - y.seq);
}

export interface SessionBuffer {
  loaded: boolean;
  events: SessionEvent[];
  lastSeq: number;
  /** the history is loaded newest first in pages; true while older pages are still in the database */
  hasOlder: boolean;
  /** live text deltas keyed by `${messageId}:${index}`, dropped once the final text arrives */
  streaming: Record<string, string>;
  /** last time the buffer was loaded, shown or received an event, for evicting old ones */
  usedAt: number;
  /** a chat asked for this session: its events are kept. Missing: only the text being written right now is (applyBackground). */
  open?: boolean;
}

interface SessionEventsState {
  buffers: Record<string, SessionBuffer>;
  /** a chat shows the session from now on; before its history is asked for, so nothing in between is missed */
  open: (sessionId: string) => void;
  /** the newest page of the persisted history */
  setHistory: (sessionId: string, events: SessionEvent[]) => void;
  /** a page loaded with beforeSeq = the oldest seq in the buffer; ignored while the buffer is not loaded */
  prependOlder: (sessionId: string, events: SessionEvent[]) => void;
  /** text deltas are collected and written once per frame (`flushDeltas`); every other event first writes them */
  apply: (ev: SessionEvent) => void;
  /**
   * An event of a session no chat has open. The database has it; here only the text of the running
   * message is kept, so a chat opened in the middle of it shows the whole text.
   */
  applyBackground: (ev: SessionEvent) => void;
  flushDeltas: () => void;
  /** forgets one session, e.g. after it was deleted */
  drop: (sessionId: string) => void;
  /**
   * Keeps the buffers in `keep` and at most `max` of the others, most recently used first. Those others
   * keep one page; the rest of a long session is paged in again when somebody scrolls up.
   */
  evict: (keep: ReadonlySet<string>, max: number) => void;
  /** after a sidecar restart: events may have been missed, so every buffer reloads its history */
  markAllStale: () => void;
}

/**
 * Text deltas waiting for the next frame, per session and `${messageId}:${index}`. Writing each token
 * on its own re-rendered the chat dozens of times per frame; one write per frame is enough to see.
 */
let pendingDeltas = new Map<string, Map<string, string>>();
let flushHandle: number | null = null;

const nextFrame: (cb: () => void) => number =
  typeof requestAnimationFrame === "function" ? (cb) => requestAnimationFrame(cb) : (cb) => setTimeout(cb, 16) as unknown as number;
const cancelFrame = (h: number) => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(h) : clearTimeout(h));

function clearPendingDeltas(sessionId?: string) {
  if (sessionId === undefined) pendingDeltas = new Map();
  else pendingDeltas.delete(sessionId);
  if (!pendingDeltas.size && flushHandle !== null) {
    cancelFrame(flushHandle);
    flushHandle = null;
  }
}

const empty = (): SessionBuffer => ({ loaded: false, events: [], lastSeq: 0, hasOlder: false, streaming: {}, usedAt: Date.now() });

const without = (buffers: Record<string, SessionBuffer>, id: string) => {
  const next = { ...buffers };
  delete next[id];
  return next;
};

export const useSessionEvents = create<SessionEventsState>((set, get) => ({
  buffers: {},
  open: (sessionId) =>
    set((s) => {
      const cur = s.buffers[sessionId];
      if (cur?.open) return s;
      return { buffers: { ...s.buffers, [sessionId]: { ...(cur ?? empty()), open: true, usedAt: Date.now() } } };
    }),
  setHistory: (sessionId, events) =>
    set((s) => {
      const cur = s.buffers[sessionId] ?? empty();
      // Live events may have arrived while history was loading, and a reload after a sidecar
      // restart finds older pages the user already loaded; merge by seq.
      const first = events[0]?.seq ?? Infinity;
      let older = cur.events.filter((e) => e.seq < first);
      // More than a page was missed: the kept events would leave a hole, so page them in again.
      if (older.length && pageHasOlder(events) && older.at(-1)!.seq + 1 < first) older = [];
      const merged = mergeBySeq(older.concat(events), cur.events.filter((e) => e.seq >= first));
      return {
        buffers: {
          ...s.buffers,
          [sessionId]: {
            ...cur,
            open: true,
            loaded: true,
            events: merged,
            lastSeq: merged.at(-1)?.seq ?? 0,
            hasOlder: older.length ? cur.hasOlder : pageHasOlder(events),
            usedAt: Date.now(),
          },
        },
      };
    }),
  prependOlder: (sessionId, events) =>
    set((s) => {
      const cur = s.buffers[sessionId];
      if (!cur?.loaded) return s;
      const merged = mergeBySeq(events, cur.events);
      return {
        buffers: {
          ...s.buffers,
          [sessionId]: { ...cur, events: merged, lastSeq: Math.max(cur.lastSeq, merged.at(-1)?.seq ?? 0), hasOlder: pageHasOlder(events), usedAt: Date.now() },
        },
      };
    }),
  apply: (ev) => {
    const b = ev.body;
    if (b.type === "assistant.delta") {
      const key = `${b.messageId}:${b.index}`;
      const forSession = pendingDeltas.get(ev.sessionId) ?? new Map<string, string>();
      forSession.set(key, (forSession.get(key) ?? "") + b.text);
      pendingDeltas.set(ev.sessionId, forSession);
      flushHandle ??= nextFrame(() => {
        flushHandle = null;
        get().flushDeltas();
      });
      return;
    }
    // Deltas that came before this event belong before it (the final text replaces them).
    if (pendingDeltas.has(ev.sessionId)) get().flushDeltas();
    set((s) => {
      const cur = s.buffers[ev.sessionId] ?? empty();
      if (ev.seq <= cur.lastSeq) return s;
      let streaming = cur.streaming;
      if (b.type === "assistant.text") {
        const key = `${b.messageId}:${b.index}`;
        if (key in streaming) {
          streaming = { ...streaming };
          delete streaming[key];
        }
      }
      if (b.type === "turn.result") streaming = {};
      return {
        buffers: { ...s.buffers, [ev.sessionId]: { ...cur, events: [...cur.events, ev], lastSeq: ev.seq, streaming, usedAt: Date.now() } },
      };
    });
  },
  applyBackground: (ev) => {
    const b = ev.body;
    if (b.type === "assistant.delta") return get().apply(ev);
    if (b.type !== "assistant.text" && b.type !== "turn.result" && b.type !== "status") return;
    if (pendingDeltas.has(ev.sessionId)) get().flushDeltas();
    const cur = get().buffers[ev.sessionId];
    if (!cur) return;
    const streaming = { ...cur.streaming };
    if (b.type === "assistant.text") delete streaming[`${b.messageId}:${b.index}`];
    const done = b.type === "turn.result" || (b.type === "status" && (b.status === "stopped" || b.status === "error"));
    if (done || !Object.keys(streaming).length) set((s) => ({ buffers: without(s.buffers, ev.sessionId) }));
    else set((s) => ({ buffers: { ...s.buffers, [ev.sessionId]: { ...cur, streaming } } }));
  },
  flushDeltas: () => {
    if (!pendingDeltas.size) return;
    const batch = pendingDeltas;
    clearPendingDeltas();
    set((s) => {
      const buffers = { ...s.buffers };
      for (const [sessionId, texts] of batch) {
        const cur = buffers[sessionId] ?? empty();
        const streaming = { ...cur.streaming };
        for (const [key, text] of texts) streaming[key] = (streaming[key] ?? "") + text;
        buffers[sessionId] = { ...cur, streaming };
      }
      return { buffers };
    });
  },
  drop: (sessionId) => {
    clearPendingDeltas(sessionId);
    useCardStore.getState().dropSession(sessionId);
    set((s) => {
      if (!(sessionId in s.buffers)) return s;
      const buffers = { ...s.buffers };
      delete buffers[sessionId];
      return { buffers };
    });
  },
  evict: (keep, max) => {
    const now = Date.now();
    const buffers = { ...get().buffers };
    let changed = false;
    // Not a rendered value: written in place, so nothing renders for it.
    for (const id of keep) if (buffers[id]) buffers[id].usedAt = now;
    const others = Object.entries(buffers)
      .filter(([id, b]) => !keep.has(id) && (b.open || b.loaded))
      .sort(([, a], [, b]) => b.usedAt - a.usedAt);
    // Only events go: what was typed into a card (an answer, a reason) is nowhere else and stays.
    for (const [id, b] of others.slice(max)) {
      // In the middle of a message: back to what applyBackground keeps.
      if (Object.keys(b.streaming).length) buffers[id] = { ...empty(), streaming: b.streaming };
      else delete buffers[id];
      changed = true;
    }
    for (const [id, b] of others.slice(0, max)) {
      if (b.events.length <= EVENT_PAGE_SIZE) continue;
      buffers[id] = { ...b, events: b.events.slice(-EVENT_PAGE_SIZE), hasOlder: true };
      changed = true;
    }
    if (changed) set({ buffers });
  },
  markAllStale: () => {
    clearPendingDeltas();
    set((s) => ({
      buffers: Object.fromEntries(Object.entries(s.buffers).map(([id, b]) => [id, { ...b, loaded: false, streaming: {} }])),
    }));
  },
}));

/**
 * Pages older history into a loaded buffer: one page, or with `untilSeq` as many as it takes until
 * that seq is covered. Resolves false when the buffer is gone or no older pages are left before
 * that point; fetch errors propagate.
 */
export async function loadOlderPages(
  sessionId: string,
  fetchPage: (beforeSeq: number) => Promise<SessionEvent[]>,
  opts: { untilSeq?: number; beforeApply?: () => void } = {},
): Promise<boolean> {
  const { untilSeq, beforeApply } = opts;
  do {
    const b = useSessionEvents.getState().buffers[sessionId];
    const oldest = b?.loaded ? b.events[0] : undefined;
    if (untilSeq !== undefined && oldest && oldest.seq <= untilSeq) return true;
    if (!oldest || !b?.hasOlder) return false;
    const page = await fetchPage(oldest.seq);
    beforeApply?.();
    useSessionEvents.getState().prependOlder(sessionId, page);
    if (!page.length) return false;
  } while (untilSeq !== undefined);
  return true;
}
