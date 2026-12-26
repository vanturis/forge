import { useEffect, useRef, type RefObject } from "react";
import { cn } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import { pageScene, type PageRoom } from "./page-scenes";
import { usageScene, type UsageState } from "./usage-scene";

/** Screen pixels per pixel of the picture. */
const ZOOM = 2;
const PAGE_ZOOM = 3;

/** A page that wakes up or is uncovered still shows its last picture; it moves on once the page itself has come to rest. */
const WAKE_MS = 450;

/** Runs a picture on the canvas; `start` gets whether it has to stand still. */
function useScene(canvas: RefObject<HTMLCanvasElement | null>, start: (el: HTMLCanvasElement, still: boolean) => () => void, name: string) {
  const run = useRef(start);
  const drawn = useRef<string | null>(null);
  // Settings and extensions blur everything behind them: a picture moving there would have the whole window blurred anew in every frame.
  const covered = useUi((s) => s.settingsOpen || s.extensionsOpen);
  useEffect(() => {
    run.current = start;
  });
  useEffect(() => {
    const el = canvas.current;
    if (covered && drawn.current === name) return;
    // Without a drawing surface (tests, a blocked canvas) the place stays empty.
    if (!el || typeof IntersectionObserver === "undefined" || typeof ResizeObserver === "undefined" || !el.getContext("2d")) return;
    let stop: (() => void) | undefined;
    const begin = () => {
      stop = run.current(el, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      drawn.current = name;
    };
    const timer = drawn.current === name ? setTimeout(begin, WAKE_MS) : begin();
    return () => {
      clearTimeout(timer ?? undefined);
      stop?.();
    };
  }, [canvas, name, covered]);
}

/**
 * A living pixel picture across the head of a page (page-scenes.ts), in the colors of the chosen scheme. Behind the
 * title, on the left, it is dim and out of focus; at the bottom it melts into the page.
 * Decoration only, so nothing for screen readers. It runs only while it is on screen and stands still
 * for people who asked their system for less motion.
 */
export function PixelScene({ name, className }: { name: PageRoom; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useScene(canvas, (el, still) => pageScene(el, name, still, PAGE_ZOOM), name);
  return (
    <div aria-hidden className={cn("pixel-scene pointer-events-none select-none overflow-hidden", className)}>
      <canvas ref={canvas} className="block w-full shrink-0 bg-bg text-accent" />
      <span className="pixel-scene-blur absolute inset-0" />
    </div>
  );
}

/** The meter of the usage card: glowing iron up to the used share, with its robot (usage-scene.ts). */
export function PixelUsage({ value, working, className }: UsageState & { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef<UsageState>({ value, working });
  useEffect(() => {
    state.current = { value, working };
  }, [value, working]);
  useScene(canvas, (el, still) => usageScene(el, still, ZOOM, () => state.current), "usage");
  return (
    <div aria-hidden className={cn("pixel-scene pointer-events-none h-14 select-none overflow-hidden", className)}>
      <canvas ref={canvas} className="block w-full" />
    </div>
  );
}
