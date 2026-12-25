/**
 * Pixel effects over the whole window: what is deleted breaks into pixels and falls (`prepareShatter`),
 * what succeeded throws sparks (`sparks`). Elements that can be deleted carry `data-thing="<kind>:<id>"`.
 */

export interface Pixel {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** seconds until it moves, seconds it lives from then on */
  wait: number;
  life: number;
  color: string;
}

/** Edge of a pixel; places snap to it, so the picture stays pixel art while it moves. */
export const PIXEL = 6;
const GRAVITY = 900;
/** More would cost frames; bigger things get every second pixel. */
const MAX_PIXELS = 2600;

/** Where a pixel is `t` seconds after the start; null: gone. */
export function pixelAt(p: Pixel, t: number): { x: number; y: number; size: number } | null {
  const own = t - p.wait;
  if (own <= 0) return { x: p.x, y: p.y, size: PIXEL };
  if (own >= p.life) return null;
  const snap = (v: number) => Math.round(v / 2) * 2;
  // It shrinks in steps at the end instead of fading.
  const left = 1 - own / p.life;
  return { x: snap(p.x + p.vx * own), y: snap(p.y + p.vy * own + (GRAVITY * own * own) / 2), size: left > 0.45 ? PIXEL : left > 0.2 ? PIXEL - 2 : 2 };
}

interface Patch {
  left: number;
  top: number;
  right: number;
  bottom: number;
  color: string;
  /** share of its pixels that take the color; words are thin, surfaces are full */
  cover: number;
}

/** Tiles a rectangle with pixels; the last patch over a place gives the color, `base` the ones without. They break off from the left. */
export function shatterPixels(box: { left: number; top: number; width: number; height: number }, base: readonly string[], patches: readonly Patch[], random = Math.random): Pixel[] {
  const cols = Math.ceil(box.width / PIXEL);
  const rows = Math.ceil(box.height / PIXEL);
  const keep = Math.min(1, MAX_PIXELS / Math.max(1, cols * rows));
  const out: Pixel[] = [];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      if (keep < 1 && random() > keep) continue;
      const x = box.left + c * PIXEL;
      const y = box.top + r * PIXEL;
      const at = patches.findLast((p) => x + 3 >= p.left && x + 3 < p.right && y + 3 >= p.top && y + 3 < p.bottom && random() < p.cover);
      out.push({ x, y, vx: 30 + random() * 190, vy: -60 - random() * 230, wait: (c / Math.max(1, cols)) * 0.2 + random() * 0.12, life: 0.45 + random() * 0.65, color: at?.color ?? base[Math.min(base.length - 1, Math.floor(random() * base.length))]! });
    }
  }
  return out;
}

const EMBERS = ["#fb8f34", "#ffb95c", "#ffe09a", "#fff4d6", "#e8691b"];

export function sparkPixels(x: number, y: number, count = 34, random = Math.random): Pixel[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI * (0.08 + random() * 0.84);
    const speed = 160 + random() * 320;
    return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, wait: random() * 0.08, life: 0.4 + random() * 0.6, color: EMBERS[i % EMBERS.length]! };
  });
}

const quiet = () => typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || document.visibilityState !== "visible";

let bursts = 0;

/** Plays pixels once on a canvas of its own above everything; clicks go through it. */
function play(pixels: Pixel[], fromSparks = false) {
  if (!pixels.length) return;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext?.("2d");
  if (!ctx) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * scale);
  canvas.height = Math.round(window.innerHeight * scale);
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.pixelBurst = "";
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", pointerEvents: "none", zIndex: "2147483000" });
  // Above the pictures of a movement between views (page-morph.ts) as well.
  canvas.style.setProperty("view-transition-name", `pixel-burst-${++bursts}`);
  document.body.append(canvas);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const end = Math.max(...pixels.map((p) => p.wait + p.life));
  const started = performance.now();
  const draw = (now: number) => {
    const t = Math.max(0, (now - started) / 1000);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const p of pixels) {
      const at = fromSparks && t < p.wait ? null : pixelAt(p, t);
      if (!at) continue;
      ctx.fillStyle = p.color;
      ctx.fillRect(at.x, at.y, at.size, at.size);
    }
    if (t < end) requestAnimationFrame(draw);
    else canvas.remove();
  };
  draw(started);
}

const opaque = (color: string) => !!color && color !== "transparent" && !/(?:,|\/)\s*0\)$/.test(color);

/** Pixels in the colors of an element: its surface, its words and its picture. */
function pixelsOf(el: HTMLElement): Pixel[] {
  const box = el.getBoundingClientRect();
  if (!box.width || !box.height || box.bottom < 0 || box.top > window.innerHeight) return [];
  // The bare surface has the color of the page behind it: its pieces are lighter, some in the color of the picture.
  const theme = getComputedStyle(document.documentElement);
  const token = (name: string, or: string) => theme.getPropertyValue(name).trim() || or;
  const picture = el.querySelector("svg.fill-current, [data-tile-icon] *") ?? el;
  const base = [token("--color-border-strong", "#38383c"), token("--color-border-strong", "#38383c"), token("--color-surface-3", "#262628"), getComputedStyle(picture).color];
  const patches: Patch[] = [];
  for (const child of [...el.querySelectorAll<Element>("*")].slice(0, 400)) {
    const r = child.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const style = getComputedStyle(child);
    if (opaque(style.backgroundColor) && style.backgroundColor !== getComputedStyle(el).backgroundColor) patches.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, color: style.backgroundColor, cover: 1 });
    const words = [...child.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && !!n.textContent?.trim());
    if (words || child instanceof SVGSVGElement) patches.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, color: style.color, cover: 0.45 });
  }
  return shatterPixels(box, base, patches);
}

/**
 * Takes the picture of everything on screen that stands for `thing`; the returned function lets it
 * break. Taken before the deletion, because the list may already be without it when the answer comes.
 */
export function prepareShatter(thing: string | null | undefined): () => void {
  if (!thing || quiet()) return () => {};
  const found = [...document.querySelectorAll<HTMLElement>("[data-thing]")].filter((el) => el.dataset.thing === thing);
  const pixels = found.flatMap(pixelsOf);
  return () => {
    // What still stands there until the list is read again must not show under its own pieces.
    for (const el of found) {
      el.style.visibility = "hidden";
      setTimeout(() => el.style.removeProperty("visibility"), 1500);
    }
    play(pixels);
  };
}

/** Sparks as from a hammer blow, out of the middle of an element. */
export function sparks(el: Element | null) {
  if (!el || quiet()) return;
  const r = el.getBoundingClientRect();
  play(sparkPixels(r.left + r.width / 2, r.top + r.height / 2), true);
}
