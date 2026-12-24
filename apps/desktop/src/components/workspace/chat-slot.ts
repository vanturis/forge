import { createContext, useContext, useLayoutEffect, type PointerEvent as ReactPointerEvent } from "react";
import type { AgentId } from "@forge/protocol";
import { useUi } from "@/stores/ui";

/**
 * Which chat a component sits in: the main chat of the workspace (`pane` null) or a split pane. Starting,
 * forking or clearing a session changes the session of this chat, not the main one.
 */
export interface ChatSlot {
  pane: string | null;
  /** shows another session in this chat; null starts a new one */
  select: (projectId: string, active: string | null) => void;
}

export const MAIN_SLOT: ChatSlot = { pane: null, select: (projectId, active) => useUi.getState().setActiveSession(projectId, active) };

export const ChatSlotContext = createContext<ChatSlot>(MAIN_SLOT);

export const useChatSlot = () => useContext(ChatSlotContext);

/** Follow the chat on entry. A manual choice survives updates to the same conversation. */
export function useChatUsage(pane: string | null, key: string, agent: AgentId | null) {
  const active = useUi((s) => s.usagePane === pane);
  useLayoutEffect(() => {
    const ui = useUi.getState();
    if (active && agent && ui.usageCard !== agent) ui.showUsageOf(agent);
  }, [active, key, agent]);

  useLayoutEffect(() => () => {
    if (pane && useUi.getState().usagePane === pane) useUi.setState({ usagePane: null });
  }, [pane]);

  return () => {
    if (!active) useUi.setState({ usagePane: pane });
  };
}

/** The split view of the workspace; null in a chat window. */
export interface SplitLayout {
  /** areas on screen, the main one included */
  shown: number;
  /** how many areas the view holds at its current size */
  capacity: number;
  /** width of the main area; null until measured */
  mainWidth: number | null;
  /** starts moving an area by its grip ("main" or a pane id); dropped on another area, the two swap places */
  startAreaDrag: (area: string, e: ReactPointerEvent) => void;
}

export const SplitLayoutContext = createContext<SplitLayout | null>(null);

export const useSplitLayout = () => useContext(SplitLayoutContext);

/** Id of the composer field; only the main chat has it, keyboard shortcuts and "Neue Session" focus that one. */
export const composerInputId = (slot: ChatSlot) => (slot.pane ? undefined : "composer-input");

function composerOf(slot: Pick<ChatSlot, "pane">): HTMLElement | null {
  return slot.pane ? document.querySelector<HTMLElement>(`[data-split-pane="${slot.pane}"] [data-composer]`) : document.getElementById("composer-input");
}

export function focusComposer(slot: Pick<ChatSlot, "pane">) {
  composerOf(slot)?.focus();
}

export function composerFocused(slot: Pick<ChatSlot, "pane">): boolean {
  const el = composerOf(slot);
  return !!el && el === document.activeElement;
}

/** Draft key of the composer that takes over the cursor once it is there: a started session shows a new one after its history loaded. */
let focusNext: string | null = null;

export function handFocusTo(draftKey: string) {
  focusNext = draftKey;
}

/** Whether the composer of this draft should take the cursor; not when the user has put it elsewhere since. */
export function takesFocus(draftKey: string): boolean {
  if (focusNext !== draftKey) return false;
  focusNext = null;
  return !document.activeElement || document.activeElement === document.body;
}

/**
 * Opens a chat like the sidebar does (`openProject`) and puts the cursor into the area that shows it. Already
 * on screen in the split view, nothing moves; otherwise the chat opens alone.
 */
export function openChat(projectId: string, sessionId?: string | null) {
  const ui = useUi.getState();
  ui.openProject(projectId, sessionId);
  const panes = useUi.getState().splitPanes;
  if (!panes.length) return;
  const pane = sessionId ? panes.find((p) => p.projectId === projectId && p.active === sessionId) : undefined;
  requestAnimationFrame(() => focusComposer({ pane: pane?.id ?? null }));
}
