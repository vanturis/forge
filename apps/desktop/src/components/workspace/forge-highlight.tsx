import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Colour of a FORGE card: the accent of the color scheme for what FORGE did, yellow and red when it was refused or failed. */
export type ForgeTone = "accent" | "warning" | "danger";

export const FORGE_ICON_TONE: Record<ForgeTone, string> = { accent: "text-accent", warning: "text-warning", danger: "text-danger" };

/** The box has to stand out from Claude's own text and steps (owner's wish): what FORGE does is seen at a glance. */
export const FORGE_BOX_TONE: Record<ForgeTone, string> = {
  accent: "border-accent/40 bg-accent-soft",
  warning: "border-warning/40 bg-warning-soft",
  danger: "border-danger/40 bg-danger-soft",
};

/**
 * The frame of a highlighted card. As wide as what it says; a Collapse directly in it opens it to the full width.
 * `inline`: for a box inside a button, which has no details of its own.
 */
export function HighlightBox({ className, inline = false, children, ...data }: { className: string; inline?: boolean; children: ReactNode } & Record<`data-${string}`, string>) {
  const box = (
    <div {...data} className={cn("fit-card max-w-full rounded-lg border px-3 py-1.5", className)}>
      {children}
    </div>
  );
  return inline ? box : <div className="fit-card-room">{box}</div>;
}

/**
 * The box of everything FORGE itself does in the chat: knowledge saved, agent started, auto-commit,
 * notification. As wide as what it says, not as the chat; `wide` for content that needs the room (pictures side
 * by side). Rows using it put their gutter icon 7px lower (`FORGE_MARKER_OFFSET`), level with the first text line.
 */
export function ForgeHighlight({ tone, wide = false, inline, children }: { tone: ForgeTone; wide?: boolean; inline?: boolean; children: ReactNode }) {
  if (wide)
    return (
      <div data-forge-highlight={tone} className={cn("group/forge max-w-full rounded-lg border px-3 py-1.5", FORGE_BOX_TONE[tone])}>
        {children}
      </div>
    );
  return (
    <HighlightBox data-forge-highlight={tone} inline={inline} className={cn("group/forge", FORGE_BOX_TONE[tone])}>
      {children}
    </HighlightBox>
  );
}

export const FORGE_MARKER_OFFSET = "mt-1.75";

export function ForgeLabel() {
  return <span className="shrink-0 text-2xs font-medium tracking-wide text-accent opacity-70 transition-opacity group-hover/forge:opacity-100">FORGE</span>;
}
