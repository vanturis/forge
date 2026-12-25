import { useMemo } from "react";
import { cn } from "@/lib/utils";

/** What a share looks like, from white-hot to cold iron. */
export const HEAT = {
  white: "text-[color-mix(in_srgb,var(--color-accent)_35%,#ffe9b8)]",
  hot: "text-accent",
  warm: "text-[color-mix(in_srgb,var(--color-accent)_62%,var(--color-surface))]",
  dim: "text-[color-mix(in_srgb,var(--color-accent)_30%,var(--color-surface))]",
  cold: "text-fg/[0.08]",
} as const;
export type Heat = keyof typeof HEAT;

const COLS = 72;

const noise = (x: number, y: number) => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * Which part each square belongs to, column by column. The number of squares is the share, so the picture is exact;
 * a small share still gets a few squares. Neighbouring parts interlock like embers instead of meeting at an edge.
 */
export function pixelShares(values: number[], cols: number, rows: number): number[] {
  const all = cols * rows;
  const sum = values.reduce((a, b) => a + b, 0);
  if (sum <= 0) return Array.from({ length: all }, () => values.length - 1);
  const least = Math.min(2, rows);
  const counts = values.map((v) => (v > 0 ? Math.max(least, Math.round((v / sum) * all)) : 0));
  // Rounding and the least size are taken from the largest part.
  const largest = counts.indexOf(Math.max(...counts));
  counts[largest]! += all - counts.reduce((a, b) => a + b, 0);
  const cells = Array.from({ length: all }, (_, i) => i).sort((a, b) => place(a, rows) - place(b, rows));
  const out = new Array<number>(all);
  let at = 0;
  counts.forEach((n, part) => {
    for (let i = 0; i < n; i++) out[cells[at++]!] = part;
  });
  return out;
}

/** Cells are numbered downwards, column after column. */
const place = (i: number, rows: number) => Math.floor(i / rows) + noise(Math.floor(i / rows), i % rows) * 2.4;

/** A bar of squares split into parts; `label` says the same in words. */
export function PixelBar({ parts, rows = 3, label, className }: { parts: Array<{ value: number; heat: Heat }>; rows?: number; label: string; className?: string }) {
  const key = parts.map((p) => p.value).join(" ");
  const paths = useMemo(() => {
    const values = key.split(" ").map(Number);
    const d = values.map(() => "");
    pixelShares(values, COLS, rows).forEach((part, i) => {
      d[part] += `M${Math.floor(i / rows) + 0.07} ${(i % rows) + 0.07}h.86v.86h-.86z`;
    });
    return d;
  }, [key, rows]);
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${COLS} ${rows}`} className={cn("pixel-bar block w-full", className)}>
      {paths.map((d, i) => d && <path key={i} d={d} fill="currentColor" className={HEAT[parts[i]!.heat]} />)}
    </svg>
  );
}
