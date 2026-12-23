import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * The places in the bar of an area that its chat fills: the session picker with its state next to the
 * project, its menu before the permission profile, and the session's actions on the right. The chat sits below the bar, so it reaches them
 * through portals and keeps its own context (slot, pane, file links).
 */
interface BarSlots {
  lead: HTMLElement | null;
  menu: HTMLElement | null;
  actions: HTMLElement | null;
  setLead: (el: HTMLElement | null) => void;
  setMenu: (el: HTMLElement | null) => void;
  setActions: (el: HTMLElement | null) => void;
}

const SETTERS = { lead: "setLead", menu: "setMenu", actions: "setActions" } as const;

const BarSlotsContext = createContext<BarSlots | null>(null);

/** Around the bar of an area and the chat below it. */
export function BarSlotsProvider({ children }: { children: ReactNode }) {
  const [lead, setLead] = useState<HTMLElement | null>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [actions, setActions] = useState<HTMLElement | null>(null);
  const value = useMemo(() => ({ lead, menu, actions, setLead, setMenu, setActions }), [lead, menu, actions]);
  return <BarSlotsContext.Provider value={value}>{children}</BarSlotsContext.Provider>;
}

/** Where the bar takes the chat's part; `contents`, so the parts lay out as the bar's own children. */
export function BarSlot({ name, className }: { name: keyof typeof SETTERS; className?: string }) {
  const slots = useContext(BarSlotsContext);
  if (!slots) return null;
  return <div ref={slots[SETTERS[name]]} data-bar-slot={name} className={className ?? "contents"} />;
}

/** Whether a bar above takes the session's parts; without one the chat draws its own bar (chat window). */
export function useHasBarSlots(): boolean {
  return useContext(BarSlotsContext) !== null;
}

/** Renders into a slot of the bar; nothing until the bar is there. */
export function InBarSlot({ name, children }: { name: keyof typeof SETTERS; children: ReactNode }) {
  const slots = useContext(BarSlotsContext);
  const el = slots?.[name];
  return el ? createPortal(children, el) : null;
}
