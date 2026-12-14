import type { ReactNode } from "react";
import { cn, formatPercent } from "@/lib/utils";
import { t } from "@/i18n";
import { Skeleton } from "./skeleton";

export type MeterTone = "ok" | "warn" | "danger";

/** Plan windows warn later than the context window, like the bars in the sidebar. */
export const usageTone = (pct: number): MeterTone => (pct >= 95 ? "danger" : pct >= 80 ? "warn" : "ok");

export const toneText = (tone: MeterTone) => (tone === "danger" ? "text-danger" : tone === "warn" ? "text-warning" : "text-fg");
export const toneFill = (tone: MeterTone) => (tone === "danger" ? "bg-danger" : tone === "warn" ? "bg-warning" : "bg-accent");

const SEGMENTS = 24;

/** The segmented bar of the sidebar card; at least one segment lights up as soon as anything is used. */
export function SegmentedBar({ value, tone, className }: { value: number; tone: MeterTone; className?: string }) {
  const pct = Math.min(100, Math.max(0, value));
  const filled = pct > 0 ? Math.max(1, Math.round((pct / 100) * SEGMENTS)) : 0;
  return (
    <div className={cn("flex h-2 gap-[3px]", className)} aria-hidden>
      {Array.from({ length: SEGMENTS }, (_, i) => (
        <span key={i} className={cn("flex-1 rounded-[2px] transition-colors duration-300", i < filled ? toneFill(tone) : "bg-fg/[0.08]")} />
      ))}
    </div>
  );
}

/** The thin bar for secondary values, on the same track as the segmented one. */
export function ThinBar({ value, className, fill = "bg-fg/45" }: { value: number; className?: string; fill?: string }) {
  return (
    <div className={cn("h-1 min-w-0 overflow-hidden rounded-full bg-fg/[0.08]", className)}>
      <div className={cn("h-full rounded-full transition-[width] duration-300", fill)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

/** A large share with its unit, as in the sidebar card. */
export function Figure({ value, tone = "ok", title }: { value: string; tone?: MeterTone; title?: string }) {
  return (
    <span className={cn("shrink-0 text-title font-semibold leading-none tracking-tight tabular-nums", toneText(tone))} title={title}>
      {value}
      <span className="ml-0.5 text-small font-medium text-muted">%</span>
    </span>
  );
}

/**
 * A labelled share like the sidebar card: name and large percent, the segmented bar, an optional detail line
 * (usage windows, context window). `precise` shows one decimal (plan usage, which Claude Code reports that
 * way), otherwise whole percent.
 */
export function Meter({ label, value, detail, toneOf, precise = false }: { label: string; value: number; detail?: ReactNode; toneOf: (pct: number) => MeterTone; precise?: boolean }) {
  const pct = Math.max(0, precise ? Math.round(value * 10) / 10 : Math.round(value));
  const tone = toneOf(pct);
  return (
    <div role="progressbar" aria-valuenow={Math.min(100, pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-small text-muted">{label}</span>
        <Figure value={formatPercent(pct)} tone={tone} title={t.usage.used(formatPercent(pct))} />
      </div>
      <SegmentedBar value={pct} tone={tone} className="mt-2.5" />
      {detail && <div className="mt-2 text-caption text-subtle">{detail}</div>}
    </div>
  );
}

export function MeterSkeleton({ detail = true, lines = 1 }: { detail?: boolean; lines?: number }) {
  return (
    <div>
      <div className="flex h-6 items-end justify-between gap-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-5 w-14" />
      </div>
      <Skeleton className="mt-2.5 h-2 rounded-[3px]" />
      {detail && Array.from({ length: lines }, (_, i) => <Skeleton key={i} className={cn("mt-2 h-2.5", i ? "w-2/5" : "w-3/5")} />)}
    </div>
  );
}
