import type { HTMLAttributes, ReactNode } from "react";
import { windowDrag } from "@/lib/title-bar";
import { cn } from "@/lib/utils";

/**
 * The head row of an area (open project, split pane, chat window, "Geteilte Ansicht"): one height and
 * one inset for all of them, so nothing jumps between views. Dragging it moves the window.
 */
export function Bar({ className, children, rule = false, ...rest }: HTMLAttributes<HTMLElement> & { children: ReactNode; /** a hairline below it that stops short of the edges (a line across the whole width looked dated): the bar of an area, with content right under it */ rule?: boolean }) {
  return (
    <header {...windowDrag} {...rest} className={cn("clear-ground relative flex h-13 shrink-0 select-none items-center gap-2 px-3.5", rule && "rule-b", className)}>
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
 * A control in a Bar that shows a choice (session, permission profile): bare like the tabs next to
 * it, a surface only under the pointer or while its menu is open. Everything in a Bar is 36px high (h-9) with 13px text and has the corners of a field
 * (rounded-md, like buttons, selects and inputs), so nothing looks larger, smaller or rounder than its neighbours.
 */
export const BAR_CHIP =
  "flex h-9 items-center gap-2 whitespace-nowrap rounded-md px-3 text-body font-medium transition-colors duration-120 hover:bg-surface-2 data-[state=open]:bg-surface-3";

const NOTE_TONE = { neutral: "text-muted", accent: "text-accent", warning: "text-warning", danger: "text-danger" } as const;

/**
 * A remark next to the state of what a Bar shows ("1 im Hintergrund", "Nur planen"): plain text with a
 * coloured icon, like the state itself. No badge: a pill next to the 36px controls looked out of place.
 * In a narrow bar only the icon stays and the text is its tooltip: nothing in a bar is ever cut off.
 */
export function BarNote({ tone = "neutral", icon, children, className, title }: { tone?: keyof typeof NOTE_TONE; icon: ReactNode; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title ?? (typeof children === "string" ? children : undefined)} className={cn("inline-flex min-w-0 shrink-0 items-center gap-1.5 whitespace-nowrap text-body text-muted", className)}>
      <span className={cn("flex shrink-0 [&>svg]:h-3.5 [&>svg]:w-3.5", NOTE_TONE[tone])}>{icon}</span>
      <span className={cn("hidden min-w-0 truncate @5xl:inline", tone !== "neutral" && tone !== "accent" && NOTE_TONE[tone])}>{children}</span>
    </span>
  );
}

/** Thin vertical line between groups of controls in a Bar. */
export function BarDivider() {
  return <span className="mx-1 h-5 w-px shrink-0 bg-border" aria-hidden />;
}

/**
 * The look of what is chosen, the same everywhere (navigation, tabs, menus, switches): the frame with pixel
 * corners (styles.css). On the entry itself or on a plate that slides behind it.
 */
export const PICK_FRAME = "pixel-frame";
export const ACTIVE_NAV = "pixel-frame relative text-fg [&>svg:first-child]:text-accent";
/** The open chat in the sidebar's tree: grey, the frame there belongs to the navigation. */
export const ACTIVE_TINT = "bg-surface-3 text-fg";
