import { useEffect, useRef, type CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** Edge of one square, in CSS px. */
const PX = 4;
const FRAME_MS = 1000 / 24;
const FLARE_MS = 620;

/** How strongly the accent colour covers a square, from untouched to glowing. */
const GLOW = [0, 0.07, 0.15, 0.26, 0.4, 0.58];

/** Ordered dithering: neighbouring steps mix as a pattern instead of a gradient. */
const DITHER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** Where the embers lie at rest: along the bottom, or on the left around the icon of a wide row. */
type GlowFrom = "bottom" | "left";
/** How many squares they reach into a row from the left. */
const LEFT_REACH = 20;

/**
 * Step of one square. At rest the embers lie at the bottom and thin out upwards, so the words above stay easy to
 * read. `flare` (0 to 1) is a new choice catching fire: a front of heat runs through from the left and dies down.
 */
export function pickGlow(x: number, y: number, cols: number, rows: number, flare = 1, from: GlowFrom = "bottom"): number {
  const depth = rows > 1 ? y / (rows - 1) : 1;
  const along = cols > 1 ? x / (cols - 1) : 0;
  const rest = from === "left" ? Math.max(0, 1 - x / LEFT_REACH) ** 1.5 * (2.2 + depth * 1.6) : depth ** 1.6 * (3.1 - along * 1.2);
  const front = flare >= 1 ? 0 : Math.max(0, 1 - Math.abs(along - flare * 1.35) * 4) * (1 - flare * 0.6) * 3;
  const lit = flare >= 1 || along <= flare * 1.35 ? rest : 0;
  const dither = DITHER[y % 4]![x % 4]! / 16;
  return Math.max(0, Math.min(GLOW.length - 1, Math.floor(lit + front + dither)));
}

/**
 * The background of whatever is chosen: a quiet plate with embers in pixels on it. The parent moves it to the choice;
 * a new `pick` lets it flare up once, after that it stands still and costs nothing.
 */
export function PixelPick({ pick, from = "bottom", enter = false, tone = "text-accent", className, style }: { pick: string | number | boolean; from?: GlowFrom; /** flares up as it appears, not only on a new pick */ enter?: boolean; /** text class with the colour of the embers */ tone?: string; className?: string; style?: CSSProperties }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef<string | number | boolean | null>(enter ? null : pick);
  useEffect(() => {
    const el = canvas.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const start = shown.current !== pick && !still ? performance.now() : null;
    shown.current = pick;
    let frame = 0;
    let drawn = 0;
    let color = "";
    let cols = 1;
    let rows = 1;
    // Read apart from drawing: measuring in every frame of the flare forced a layout of the page that is just being built.
    const measure = () => {
      cols = Math.max(1, Math.ceil(el.clientWidth / PX));
      rows = Math.max(1, Math.ceil(el.clientHeight / PX));
      color = getComputedStyle(el).color;
    };
    const draw = (flare: number) => {
      if (!color) measure();
      if (el.width !== cols) el.width = cols;
      if (el.height !== rows) el.height = rows;
      ctx.clearRect(0, 0, cols, rows);
      ctx.fillStyle = color;
      for (let x = 0; x < cols; x++) {
        for (let y = 0; y < rows; y++) {
          ctx.globalAlpha = GLOW[pickGlow(x, y, cols, rows, flare, from)]!;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    };
    const progress = () => (start === null ? 1 : Math.min(1, (performance.now() - start) / FLARE_MS));
    const step = (now: number) => {
      const at = progress();
      if (at >= 1 || now - drawn >= FRAME_MS) {
        drawn = now;
        draw(at);
      }
      if (at < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // The plate changes its width on the way to a longer word, and the accent colour with the scheme.
    const redraw = () => {
      measure();
      draw(progress());
    };
    const size = new ResizeObserver(redraw);
    size.observe(el);
    const scheme = new MutationObserver(redraw);
    scheme.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class", "data-theme"] });
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      scheme.disconnect();
    };
  }, [pick, from]);
  return (
    <span aria-hidden className={cn("pixel-pick pointer-events-none absolute overflow-hidden bg-surface-3", className)} style={style}>
      <canvas ref={canvas} className={cn("absolute inset-0 h-full w-full [image-rendering:pixelated]", tone)} />
    </span>
  );
}
