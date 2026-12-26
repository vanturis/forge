import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Check, Gauge, RotateCcw } from "lucide-react";
import type { MenuItem } from "@/components/ui/dropdown";
import { contextItems } from "@/lib/context-menu";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { drawEmbers, EMBER_PX } from "./effort-embers";

/** Room for the label on the left and for the last mark on the right, in px. */
const LEFT = 122;
const RIGHT = 10;
/** Heat of the default: the iron is warm, more is not said about it. */
const EMBERS = 0.45;
const FRAME_MS = 1000 / 15;
/** Height of the track in squares (h-8). */
const ROWS = 32 / EMBER_PX;

export const effortName = (level: string | null) => t.chat.composer.effortNames[level ?? "default"] ?? level ?? "";

/**
 * The effort as a slider: a bar of iron in pixels that glows from dark red to white heat, with more
 * sparks the higher it stands. The first stop is "default" (no choice of its own): embers that barely glow. Dragging only previews; the
 * level is set once the pointer lets go.
 */
export function EffortSlider({ value, levels, onChange, disabled = false, more = [], className }: { value: string | null; levels: readonly string[]; onChange: (level: string | null) => void; disabled?: boolean; /** further entries of the context menu */ more?: MenuItem[]; className?: string }) {
  const c = t.chat.composer;
  const stops: Array<string | null> = [null, ...levels];
  const last = stops.length - 1;
  const [drag, setDrag] = useState<number | null>(null);
  const index = drag ?? Math.max(0, stops.indexOf(value));
  const fill = last ? index / last : 0;
  const track = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  /** glowing columns right now, on the way to the level */
  const edge = useRef(0);
  /** how hot the iron gets, 0 to 1 */
  const heat = useRef(EMBERS);
  const pick = (i: number) => {
    const next = Math.min(last, Math.max(0, i));
    if (stops[next] !== value) onChange(stops[next]!);
  };

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext?.("2d");
    if (!el || !ctx) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let timer = 0;
    let drawn = 0;
    // Told by the observer, never asked for while drawing: that made the browser lay out the whole chat on every frame.
    let width = el.clientWidth;
    const draw = (now: number) => {
      const cols = Math.max(1, Math.ceil(width / EMBER_PX));
      // At the top the whole bar glows, also the rest behind the handle.
      const target = fill >= 1 ? cols : Math.round((LEFT + (width - LEFT - RIGHT) * fill) / EMBER_PX) + (fill > 0 ? 0 : 1);
      const hot = fill > 0 ? 1 : EMBERS;
      const moving = !still && (edge.current !== target || heat.current !== hot);
      // Nobody watches a window in the background; the glow stands still there.
      if (!drawn || moving || document.hasFocus()) {
        drawn = now;
        // Square by square to the new level, faster the further it is away.
        const gap = target - edge.current;
        edge.current = still ? target : edge.current + Math.sign(gap) * Math.min(Math.abs(gap), Math.max(1, Math.round(Math.abs(gap) * 0.35)));
        heat.current = still || Math.abs(hot - heat.current) < 0.05 ? hot : heat.current + (hot - heat.current) * 0.3;
        if (el.width !== cols) el.width = cols;
        if (el.height !== ROWS) el.height = ROWS;
        drawEmbers(ctx, cols, ROWS, edge.current, Math.floor(LEFT / EMBER_PX) - 2, now / 1000, heat.current);
      }
      // 15 pictures a second; in between nothing wakes up.
      if (!still) timer = window.setTimeout(() => (frame = requestAnimationFrame(draw)), FRAME_MS);
    };
    frame = requestAnimationFrame(draw);
    const resized =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(([entry]) => {
            width = entry!.contentRect.width;
            drawn = 0;
            // Without motion the glow is drawn once per width.
            if (still) draw(performance.now());
          })
        : null;
    resized?.observe(el);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      resized?.disconnect();
    };
  }, [fill]);

  const at = (e: PointerEvent) => {
    const box = track.current!.getBoundingClientRect();
    return Math.min(last, Math.max(0, Math.round(((e.clientX - box.left - LEFT) / Math.max(1, box.width - LEFT - RIGHT)) * last)));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (disabled) return;
    const to = { ArrowRight: index + 1, ArrowUp: index + 1, ArrowLeft: index - 1, ArrowDown: index - 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    pick(to);
  };
  const x = (i: number) => `calc(${LEFT}px + (100% - ${LEFT + RIGHT}px) * ${last ? i / last : 0})`;
  const name = effortName(stops[index]!);

  return (
    <div
      ref={track}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={c.effort}
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={index}
      aria-valuetext={name}
      aria-disabled={disabled || undefined}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        if (disabled || e.button !== 0) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        setDrag(at(e));
      }}
      onPointerMove={(e) => {
        if (drag !== null) setDrag(at(e));
      }}
      onPointerUp={() => {
        if (drag === null) return;
        pick(drag);
        setDrag(null);
      }}
      onPointerCancel={() => setDrag(null)}
      onContextMenu={contextItems(() => [
        ...(disabled ? [] : stops).map((s, i) => ({
          label: s ? `${c.effort}: ${effortName(s)}` : c.effortReset,
          icon: s === value ? <Check className="h-3.5 w-3.5" /> : s ? <Gauge className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" />,
          onSelect: () => pick(i),
        })),
        ...more,
      ])}
      className={cn(
        "group/effort relative h-8 shrink-0 touch-none select-none rounded-sm text-small",
        disabled ? "opacity-50" : "cursor-pointer",
        className,
      )}
    >
      {/* Corners in steps, on a layer of its own so the focus ring around the track is not cut. */}
      <div aria-hidden className="pixel-corners absolute inset-0 overflow-hidden bg-surface-3 transition-colors duration-120 group-hover/effort:bg-border-strong">
        <canvas ref={canvas} className="absolute inset-0 h-full w-full [image-rendering:pixelated]" />
      </div>
      {stops.map((_, i) => i > index && <Mark key={i} left={x(i)} dots={i === last ? 4 : i === last - 1 ? 2 : 1} />)}
      <span aria-hidden className="absolute top-1/2 h-5 w-1 -translate-x-1/2 -translate-y-1/2 bg-[#fff4d6] shadow-[0_0_0_2px_#17110f] transition-[left] duration-200 ease-snappy" style={{ left: x(index) }} />
      <span aria-hidden className="absolute inset-y-0 left-3 flex items-center gap-1.5 overflow-hidden whitespace-nowrap">
        <span className="text-white/75">{c.effort}</span>
        <span key={name} className={"animate-slide-up-in font-semibold text-white"}>
          {name}
        </span>
      </span>
    </div>
  );
}

/** A stop still ahead: a square, and at the top two and four of them. */
function Mark({ left, dots }: { left: string; dots: 1 | 2 | 4 }) {
  return (
    <span aria-hidden className={cn("absolute top-1/2 grid -translate-x-1/2 -translate-y-1/2 gap-0.5", dots === 4 && "grid-cols-2")} style={{ left }}>
      {Array.from({ length: dots }, (_, i) => (
        <span key={i} className="h-[3px] w-[3px] bg-subtle" />
      ))}
    </span>
  );
}
