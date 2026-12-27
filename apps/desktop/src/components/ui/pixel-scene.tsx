import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { cn } from "@/lib/utils";
import { useStill } from "@/lib/design";
import { useUi } from "@/stores/ui";
import { pageScene, type PageRoom } from "./page-scenes";
import type { Picture } from "./picture";
import { usageScene, type UsageState } from "./usage-scene";

/** Screen pixels per pixel of the picture. */
const ZOOM = 2;
const PAGE_ZOOM = 3;

/** A page that wakes up or is uncovered still shows its last picture; it moves on once the page itself has come to rest. */
const WAKE_MS = 450;

/** Runs a picture on the canvas. It is kept while the page sleeps, so it goes on where it stopped. */
function useScene(canvas: RefObject<HTMLCanvasElement | null>, paint: (el: HTMLCanvasElement) => Picture, name: string) {
  const make = useRef(paint);
  const kept = useRef<{ name: string; picture: Picture } | null>(null);
  // Settings and extensions blur everything behind them: a picture moving there would have the whole window blurred anew in every frame.
  const covered = useUi((s) => s.settingsOpen || s.extensionsOpen);
  const still = useStill();
  useEffect(() => {
    make.current = paint;
  });
  // Before the page is painted: the window or the sidebar may have changed the width while it slept, and the old
  // picture would stand there stretched until it moves on.
  useLayoutEffect(() => kept.current?.picture.fit(), []);
  useEffect(() => {
    const el = canvas.current;
    const known = kept.current?.name === name ? kept.current.picture : null;
    if (covered && known) return;
    // Without a drawing surface (tests, a blocked canvas) the place stays empty.
    if (!el || typeof IntersectionObserver === "undefined" || typeof ResizeObserver === "undefined" || !el.getContext("2d")) return;
    let stop: (() => void) | undefined;
    const picture = known ?? make.current(el);
    kept.current = { name, picture };
    const begin = () => {
      stop = picture.play(still);
    };
    const timer = known ? setTimeout(begin, WAKE_MS) : begin();
    return () => {
      clearTimeout(timer ?? undefined);
      stop?.();
    };
  }, [canvas, name, covered, still]);
  return kept;
}

/**
 * A living pixel picture across the head of a page (page-scenes.ts), in the colors of the chosen scheme. Behind the
 * title, on the left, it is dim and out of focus; at the bottom it melts into the page.
 * Decoration only, so nothing for screen readers. It runs only while it is on screen and stands still
 * in low power mode and for people who asked their system for less motion.
 */
export function PixelScene({ name, className }: { name: PageRoom; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useScene(canvas, (el) => pageScene(el, name, PAGE_ZOOM), name);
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
  const kept = useScene(canvas, (el) => usageScene(el, ZOOM, () => state.current), "usage");
  const still = useStill();
  // Standing still it does not get to a new value on its own.
  useEffect(() => {
    if (still) kept.current?.picture.settle();
  }, [kept, still, value, working]);
  return (
    <div aria-hidden className={cn("pixel-scene pointer-events-none h-14 select-none overflow-hidden", className)}>
      <canvas ref={canvas} className="block w-full" />
    </div>
  );
}
