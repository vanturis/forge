import type { HTMLAttributes, ReactNode } from "react";
import { windowDrag } from "@/lib/title-bar";
import { cn } from "@/lib/utils";

/**
 * The head row of an area (open project, split pane, chat window, "Geteilte Ansicht"): one height and
 * one inset for all of them, so nothing jumps between views. Dragging it moves the window.
 */
export function Bar({ className, children, ...rest }: HTMLAttributes<HTMLElement> & { children: ReactNode }) {
  return (
    <header {...windowDrag} {...rest} className={cn("relative flex h-13 shrink-0 select-none items-center gap-2 px-3.5", className)}>
      {children}
    </header>
  );
}

/** A tool row inside a panel (file path, branch, filter): lower than the Bar, with a hairline below it. */
export function SubBar({ className, children, ...rest }: HTMLAttributes<HTMLDivElement> & { children?: ReactNode }) {
  return (
    <div {...rest} className={cn("flex h-10 shrink-0 items-center gap-2 rule-b px-3 text-small", className)}>
      {children}
    </div>
  );
}

/**
 * A control in a Bar that shows a choice (session, permission profile): the same box as the tab tray
 * next to it. Everything in a Bar is 36px high (h-9) with 13px text and has the corners of a field
 * (rounded-md, like buttons, selects and inputs), so nothing looks larger, smaller or rounder than its neighbours.
 */
export const BAR_CHIP =
  "flex h-9 items-center gap-2 whitespace-nowrap rounded-md border border-border bg-surface-2/50 px-3 text-body font-medium shadow-xs transition-colors duration-120 hover:border-border-strong hover:bg-surface-3";

/** Thin vertical line between groups of controls in a Bar. */
export function BarDivider() {
  return <span className="mx-1 h-5 w-px shrink-0 bg-border" aria-hidden />;
}

/**
 * The look of what is chosen. Navigation (sidebar, section menus) marks its entry neutral with an
 * orange icon; tabs and the open session carry the orange tint.
 */
export const ACTIVE_NAV = "bg-surface-3 text-fg shadow-xs [&>svg:first-child]:text-accent";
export const ACTIVE_TINT = "bg-accent-soft text-fg ring-1 ring-inset ring-accent/40";
