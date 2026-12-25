import { useEffect, useRef, type RefObject } from "react";
// The pictures of the website, from there: one engine and one set of drawings for both.
import { room, type Room } from "@scenes/rooms-scene";
import { smithy } from "@scenes/smithy-scene";
import { cn } from "@/lib/utils";
import { usageScene, type UsageState } from "./usage-scene";

/** Screen pixels per pixel of the picture: smaller than on the website, a page of the app is no poster. */
const ZOOM = 2;

/** Runs a picture on the canvas; `start` gets whether it has to stand still. */
function useScene(canvas: RefObject<HTMLCanvasElement | null>, start: (el: HTMLCanvasElement, still: boolean) => () => void, name: string) {
  const run = useRef(start);
  useEffect(() => {
    run.current = start;
  });
  useEffect(() => {
    const el = canvas.current;
    // Without a drawing surface (tests, a blocked canvas) the place stays empty.
    if (!el || typeof IntersectionObserver === "undefined" || typeof ResizeObserver === "undefined" || !el.getContext("2d")) return;
    return run.current(el, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, [canvas, name]);
}

/**
 * A living pixel picture of the forge: its smithy or one of its rooms, in the colors of the chosen scheme.
 * Decoration only, so nothing for screen readers. It runs only while it is on screen and stands still
 * for people who asked their system for less motion.
 */
export function PixelScene({ name, className }: { name: "smithy" | Room; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useScene(canvas, (el, still) => (name === "smithy" ? smithy(el, still, ZOOM) : room(el, name, still, ZOOM)), name);
  return (
    <div aria-hidden className={cn("pixel-scene pointer-events-none select-none overflow-hidden", className)}>
      <canvas ref={canvas} className="block w-full bg-bg text-accent" />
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
