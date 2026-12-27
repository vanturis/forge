/**
 * What every pixel picture of the site shares (smithy-scene.ts, rooms-scene.ts): a small picture drawn in whole
 * pixels and scaled up, lit pixel by pixel in few steps with a dither between them, and its robots.
 */

export const FPS = 24;
/**
 * Pause between two pictures. A frame is asked for only after it: asked for at once, the browser works through every
 * frame of the screen, 144 a second on some, to draw 24. A little shorter than a picture, the frame itself is waited for too.
 */
const PAUSE_MS = 1000 / FPS - 6;

export type RGB = readonly [number, number, number];

export interface Light {
  x: number;
  y: number;
  r: number;
  i: number;
  c: RGB;
}

export interface Layer {
  c: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
}

/** Finished pieces, hanging: s steel, l light edge, d dark, w wood, g brass. */
export const PIECES = [
  ["..g..", ".ggg.", "..w..", "ggggg", ".lsd.", ".lsd.", ".lsd.", ".lsd.", ".lsd.", ".lsd.", ".lsd.", "..s.."],
  [".lss.", "l..sd", "l..sd", "l..sd", ".lsd.", "..s..", "..s..", "..s..", "..sss", "..s..", "..sss", "....."],
  ["lssd.", "lssdd", "lssd.", "..w..", "..w..", "..w..", "..w..", "..w..", "..w..", "..w.."],
  ["..l..", "l.s.d", ".lsd.", "ls.sd", ".lsd.", "l.s.d", "..d.."],
  ["ls.sd", "l...d", "l...d", "l...d", "ls.sd", ".lsd."],
] as const;
export const PIECE_COLORS: Record<string, string> = { s: "#b3aba3", l: "#efe7dc", d: "#756d67", w: "#7d5232", g: "#d9a441" };

/** The cat, asleep and looking up. */
const CAT_ASLEEP = ["..o..o...........", "..oooo...ooooo...", ".oooooo.ootootoo.", ".oeooeoootootooo.", ".oowwooooooooooot", "..ooooooooooootTt"];
const CAT_AWAKE = ["..o..o...........", "..oooo...........", ".oooooo..........", ".oeooeo..ooooo...", ".oowwooootootoo.t", "..oooooootootooot", "..ooooooooooooot.", "..oo.oo...oo.oo.."];

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

export const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function rgb(css: string): RGB {
  const n = css.match(/[\d.]+/g)?.map(Number) ?? [249, 115, 22];
  const k = css.startsWith("color(") ? 255 : 1;
  return [n[0]! * k, n[1]! * k, n[2]! * k];
}
export const blend = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const css = (c: RGB) => `rgb(${c.map(Math.round).join(" ")})`;

export function layer(): Layer {
  const c = document.createElement("canvas");
  return { c, g: c.getContext("2d", { willReadFrequently: true })! };
}

export const rect = (g: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) => {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), w, h);
};
export const sprite = (g: CanvasRenderingContext2D, rows: readonly string[], colors: Record<string, string>, x: number, y: number) =>
  rows.forEach((row, j) => [...row].forEach((ch, i) => colors[ch] && rect(g, colors[ch], x + i, y + j, 1, 1)));

/** The same numbers in every visit, so a wall looks the same after a resize. */
export function seeded(seed: number): () => number {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Bricks above a floor of stone slabs. */
export function paintBricks(g: CanvasRenderingContext2D, W: number, H: number, floor: number) {
  const r = seeded(7);
  rect(g, "#2a211d", 0, 0, W, H);
  for (let row = 0; row * 7 < floor; row++) {
    for (let x = -(row % 2) * 8; x < W; x += 16) {
      const v = r();
      const color = v > 0.86 ? "#6b5346" : v > 0.5 ? "#5b463b" : v > 0.18 ? "#523f35" : "#453530";
      rect(g, color, x + 1, row * 7 + 1, 15, 6);
      if (r() > 0.6) rect(g, "#6f574a", x + 2 + Math.floor(r() * 9), row * 7 + 1, 3, 1);
      if (r() > 0.8) rect(g, "#3b2d27", x + 3 + Math.floor(r() * 9), row * 7 + 4, 2, 1);
    }
  }
  rect(g, "#4a3d36", 0, floor, W, H - floor);
  rect(g, "#6d5a4e", 0, floor, W, 1);
  for (let x = 0; x < W; x += 22) {
    rect(g, "#352a25", x + 9, floor + 1, 1, 6);
    rect(g, "#352a25", x, floor + 7, 1, 8);
  }
  rect(g, "#352a25", 0, floor + 7, W, 1);
}

/** The colours of fire and hot iron, from the accent of the page: 0 dark red, 1 white. */
export function heat(accent: RGB) {
  const deep = blend(accent, [70, 8, 4], 0.72);
  const hot = blend(accent, [255, 208, 110], 0.62);
  const white: RGB = [255, 247, 222];
  const ramp = (h: number): RGB => (h < 0.35 ? blend(deep, accent, h / 0.35) : h < 0.7 ? blend(accent, hot, (h - 0.35) / 0.35) : blend(hot, white, Math.min(1, (h - 0.7) / 0.3)));
  return {
    ramp,
    hot,
    white,
    warm: blend(accent, [255, 214, 150], 0.5),
    // iron cools in five steps, not evenly: that is what makes it look drawn
    iron: (h: number) => css(ramp(Math.round(Math.min(1, Math.max(0, h)) * 5) / 5)),
  };
}

export interface RobotPose {
  x: number;
  /** where the feet stand */
  y: number;
  dir: 1 | -1;
  /** step of the walk, 0 to 3; null: it stands */
  pace: number | null;
  /** sinks by a pixel while it waits */
  bob?: number;
  /** colour of the eyes; null: it blinks */
  eye: string | null;
}

/** Legs, body and head of a robot; arms and what it holds belong to the scene. Returns the top of its body. */
export function robotBody(body: Layer, glow: Layer, { x, y: ground, dir: d, pace, bob = 0, eye }: RobotPose): number {
  const g = body.g;
  const y = ground - (pace !== null && pace % 2 ? 1 : 0);
  const [near, far] = pace !== null ? ([[2, 0], [0, 1], [-2, 0], [0, -1]] as const)[pace]! : [0, 0];
  rect(g, "#6b645e", x - 3 + near, y - 4, 2, 4);
  rect(g, "#857d76", x + 1 - near, y - 4 + (far > 0 ? -1 : 0), 2, 4);
  const top = y - 12 + bob;
  // whatever shines behind the robot is covered by it
  glow.g.clearRect(x - 6, top - 9, 12, 19);
  glow.g.clearRect(x - 3, y - 4, 7, 4);
  // a dark outline keeps two of them apart when they pass each other
  rect(g, "#120c0a", x - 6, top - 9, 12, 10);
  rect(g, "#120c0a", x - 5, top, 10, 9);
  // torso with a leather apron
  rect(g, "#a59d95", x - 4, top, 8, 8);
  rect(g, "#8a5a36", x - 3, top + 2, 7, 6);
  rect(g, "#a87247", x - 3, top + 2, 7, 1);
  rect(g, "#6b4427", x - 4, top + 5, 8, 1);
  // head: a box with a visor that shows how the robot is doing
  const head = top - 8;
  rect(g, "#cfc7be", x - 5, head, 10, 8);
  rect(g, "#f1e9df", x - 5, head, 10, 1);
  rect(g, "#968e87", x - 5, head + 7, 10, 1);
  rect(g, "#968e87", d > 0 ? x - 5 : x + 4, head + 1, 1, 6);
  rect(g, "#d9a441", x - 6 + (d > 0 ? 0 : 11), head + 3, 1, 2);
  rect(g, "#17110f", x - 4 + d, head + 2, 8, 4);
  if (eye) {
    rect(glow.g, eye, x - 2 + d * 2, head + 3, 1, 2);
    rect(glow.g, eye, x + 1 + d * 2, head + 3, 1, 2);
  }
  return top;
}

/** The cat, `y` the ground it lies on. While it sleeps its back rises by a pixel. */
export function drawCat(g: CanvasRenderingContext2D, x: number, y: number, awake: boolean, clock: number) {
  const cat = awake ? CAT_AWAKE : CAT_ASLEEP;
  const top = y - cat.length;
  const outline = Object.fromEntries([..."otTew"].map((k) => [k, "#120c0a"]));
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1]] as const) sprite(g, cat, outline, x + dx, top + dy);
  sprite(g, cat, { o: "#c9ae92", t: "#7a6250", T: "#7a6250", e: awake ? "#17110f" : "#7a6250", w: "#fff4e4" }, x, top);
  if (!awake && Math.floor(clock * 0.8) % 2) rect(g, "#c9ae92", x + 9, top, 5, 1);
}

/** Light that falls on each pixel, three numbers per pixel; kept between frames. */
let fallen = new Float32Array(0);

/** Lights the body layer and puts what shines by itself on top. `fade` is how bright a row can be at all. */
export function lightUp(screen: CanvasRenderingContext2D, body: Layer, glow: Layer, lights: readonly Light[], back: RGB, fade: (y: number) => number) {
  const { width: W, height: H } = body.c;
  const lit = body.g.getImageData(0, 0, W, H);
  const own = glow.g.getImageData(0, 0, W, H).data;
  const p = lit.data;
  if (fallen.length < W * H * 3) fallen = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H * 3; i += 3) {
    fallen[i] = 0.05;
    fallen[i + 1] = 0.05;
    fallen[i + 2] = 0.055;
  }
  // Light by light and only where it reaches: most of a wide picture lies outside of any one of them.
  for (const l of lights) {
    const [lr, lg, lb] = [l.c[0] / 255, l.c[1] / 255, l.c[2] / 255];
    for (let y = 0; y < H; y++) {
      const dy = (y - l.y) * 1.15;
      const half = l.r * l.r - dy * dy;
      if (half < 0) continue;
      const reach = Math.sqrt(half);
      const end = Math.min(W - 1, Math.floor(l.x + reach));
      for (let x = Math.max(0, Math.ceil(l.x - reach)); x <= end; x++) {
        const o = (y * W + x) * 4;
        if (own[o + 3]! > 0) continue;
        const dx = x - l.x;
        const k = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / l.r) ** 1.7 * l.i;
        const at = (y * W + x) * 3;
        fallen[at]! += k * lr;
        fallen[at + 1]! += k * lg;
        fallen[at + 2]! += k * lb;
      }
    }
  }
  for (let y = 0; y < H; y++) {
    const edge = fade(y);
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      if (own[o + 3]! > 0) {
        p[o] = own[o]!;
        p[o + 1] = own[o + 1]!;
        p[o + 2] = own[o + 2]!;
        continue;
      }
      const at = (y * W + x) * 3;
      const r = fallen[at]!;
      const g = fallen[at + 1]!;
      const b = fallen[at + 2]!;
      // few steps with a dither between them, like shading by hand
      const t = BAYER[(y & 3) * 4 + (x & 3)]!;
      // stepped as one brightness: stepping the three colours apart would tint the shadows green and red
      const top = Math.max(r, g, b);
      const q = Math.min(1.25, Math.floor(top * edge * 6 + t) / 6) / top;
      p[o] = Math.min(255, back[0] + p[o]! * r * q);
      p[o + 1] = Math.min(255, back[1] + p[o + 1]! * g * q);
      p[o + 2] = Math.min(255, back[2] + p[o + 2]! * b * q);
    }
  }
  screen.putImageData(lit, 0, 0);
}

/** The light the visitor's pointer carries through the picture. */
export interface PointerLight {
  x: number;
  y: number;
  i: number;
  to: number;
}

export interface Scene {
  size(): void;
  step(dt: number): void;
  draw(): void;
  /** current size of one pixel of the picture on the screen */
  scale(): number;
  pointer: PointerLight;
}

/** Text and background colour of the canvas, read anew twice a second: asking in every frame makes the browser work out the styles of a page that is just being built. */
export function inks(canvas: HTMLCanvasElement): () => { color: RGB; back: RGB } {
  let known: { color: RGB; back: RGB } | null = null;
  let read = 0;
  return () => {
    const now = performance.now();
    if (!known || now - read > 500) {
      const style = getComputedStyle(canvas);
      known = { color: rgb(style.color), back: rgb(style.backgroundColor) };
      read = now;
    }
    return known;
  };
}

/** Runs a scene while it is on screen; `still` draws it once. Returns the clean-up. */
export function play(canvas: HTMLCanvasElement, scene: Scene, still: boolean): () => void {
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = 0;
  const loop = (now: number) => {
    const dt = Math.max(0, now - last) / 1000;
    last = now;
    scene.step(Math.min(0.1, dt));
    scene.draw();
    timer = setTimeout(() => (frame = requestAnimationFrame(loop)), PAUSE_MS);
  };
  const pause = () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    const box = canvas.getBoundingClientRect();
    const p = scene.pointer;
    p.x = (e.clientX - box.left) / scene.scale();
    p.y = (e.clientY - box.top) / scene.scale();
    p.to = p.y > -14 && p.y < canvas.height + 6 ? 0.85 : 0;
  };
  const io = new IntersectionObserver(([entry]) => {
    pause();
    if (entry?.isIntersecting && !still) {
      last = performance.now();
      frame = requestAnimationFrame(loop);
    }
  });
  io.observe(canvas);
  // the picture follows its own width, which also changes while the window stays as it is (a panel opens beside it)
  let width = canvas.clientWidth;
  const ro = new ResizeObserver(() => {
    if (canvas.clientWidth === width) return;
    width = canvas.clientWidth;
    scene.size();
    // a new size empties the canvas; the next frame may be a while away
    scene.draw();
  });
  ro.observe(canvas);
  window.addEventListener("pointermove", move, { passive: true });
  return () => {
    pause();
    io.disconnect();
    ro.disconnect();
    window.removeEventListener("pointermove", move);
  };
}
