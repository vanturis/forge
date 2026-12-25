import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Colour of a FORGE card: the accent of the color scheme for what FORGE did, yellow and red when it was refused or failed. */
export type ForgeTone = "accent" | "warning" | "danger";

export const FORGE_ICON_TONE: Record<ForgeTone, string> = { accent: "text-accent", warning: "text-warning", danger: "text-danger" };

/** Quiet like the rest of the chat: the icon in the gutter carries the colour, the box only turns red or yellow when something went wrong. */
const CARD_TONE: Record<ForgeTone, string> = {
  accent: "bg-surface-2",
  warning: "bg-warning-soft",
  danger: "bg-danger-soft",
};

/**
 * The box of everything FORGE itself does in the chat: knowledge saved, agent started, auto-commit,
 * notification. As wide as what it says, not as the chat; `wide` for content that needs the room (pictures side
 * by side). Rows using it put their gutter icon 6px lower (`FORGE_MARKER_OFFSET`), level with the first text line.
 */
export function ForgeHighlight({ tone, wide = false, children }: { tone: ForgeTone; wide?: boolean; children: ReactNode }) {
  return (
    <div data-forge-highlight={tone} className={cn("group/forge max-w-full rounded-lg px-3 py-1.5", !wide && "w-fit", CARD_TONE[tone])}>
      {children}
    </div>
  );
}

export const FORGE_MARKER_OFFSET = "mt-1.5";

export function ForgeLabel() {
  return <span className="shrink-0 text-2xs font-medium tracking-wide text-subtle opacity-60 transition-opacity group-hover/forge:opacity-100">FORGE</span>;
}
