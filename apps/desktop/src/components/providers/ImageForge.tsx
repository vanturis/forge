import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { drawForge, gridOf } from "./image-forge";

const FRAME_MS = 1000 / 15;
const GROW_S = 1.2;

/** The place an image will take, alive while it is being made. `ratio`: width by height. The parent gives it its size. */
export function ImageForge({ ratio, className }: { ratio: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { cols, rows } = gridOf(ratio);
  useEffect(() => {
    const ctx = canvas.current?.getContext?.("2d");
    if (!ctx) return;
    const picture = ctx.createImageData(cols, rows);
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return drawForge(ctx, picture, 2);
    let frame = 0;
    let timer = 0;
    const start = performance.now();
    const draw = (now: number) => {
      const time = Math.max(0, now - start) / 1000;
      drawForge(ctx, picture, time, 1 - (1 - Math.min(1, time / GROW_S)) ** 3);
      timer = window.setTimeout(() => (frame = requestAnimationFrame(draw)), FRAME_MS);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [cols, rows]);
  return <canvas ref={canvas} aria-hidden width={cols} height={rows} className={cn("block h-full w-full [image-rendering:pixelated]", className)} />;
}

/** Squares along the longer side, step by step, until the image itself is there. */
const STEPS = [8, 14, 24, 40, 72, 128];
const STEP_MS = 95;

/** Lies over an image that has just been made: it comes out of coarse squares that get finer. */
export function PixelReveal({ src }: { src: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState(() => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (done) return;
    const ctx = canvas.current?.getContext?.("2d");
    let timer = 0;
    const image = new Image();
    const step = (i: number) => {
      const el = canvas.current;
      const long = STEPS[i];
      if (!el || !ctx || !long) return setDone(true);
      const { cols, rows } = gridOf(image.naturalWidth / Math.max(1, image.naturalHeight));
      const scale = long / Math.max(cols, rows);
      el.width = Math.max(1, Math.round(cols * scale));
      el.height = Math.max(1, Math.round(rows * scale));
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, el.width, el.height);
      timer = window.setTimeout(() => step(i + 1), STEP_MS);
    };
    image.onload = () => step(0);
    image.onerror = () => setDone(true);
    image.src = src;
    return () => {
      clearTimeout(timer);
      image.onload = image.onerror = null;
    };
  }, [src, done]);
  return done ? null : <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 z-20 h-full w-full rounded-md bg-surface-2 [image-rendering:pixelated]" />;
}
