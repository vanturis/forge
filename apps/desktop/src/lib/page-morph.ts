import { startTransition, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { View } from "@/stores/ui";

/**
 * Movement between the views of the main area: pages pass each other in the order of the sidebar, a project's
 * card grows into its workspace and shrinks back. The store switches at once, so the sidebar answers in the same
 * frame; the main area follows after the short way out.
 *
 * Only transform and opacity move, through `Element.animate`: that runs on the compositor and stays smooth while
 * React builds the next view. Do not use the browser's view transitions here: they freeze the whole window until
 * the new view stands and swallow every click meanwhile.
 *
 * Marks in the markup: `data-shell` (main area), `data-view="<view>"` (a view inside it), `data-page-body` (what
 * scrolls in it), `data-tile="<project id>"` with `data-tile-icon` and `data-tile-name` inside, `data-open-icon` /
 * `data-open-name` (header of the open project).
 */

const ORDER: Record<View, number> = { home: 0, projects: 1, sessions: 2, report: 3, workspace: 4 };
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
/** The way out. The next view is built after it, so quick clicks through the menu only build the last one. */
const OUT_MS = 80;
/** How long the next view may be built in slices before it is built in one go. */
const SLICES_MS = 150;
const IN_MS = 340;
const GROW_MS = 360;
/** How long a project's header may take to appear before its icon and name give up on flying there. */
const WAIT_MS = 400;

export function canMorph(): boolean {
  return typeof document !== "undefined" && typeof Element.prototype.animate === "function" && document.visibilityState === "visible" && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

const shell = () => document.querySelector<HTMLElement>("[data-shell]");
const viewOf = (view: View) => document.querySelector<HTMLElement>(`[data-view="${view}"]`);
const inside = (el: HTMLElement | null | undefined, mark: string) => el?.querySelector<HTMLElement>(`[${mark}]`) ?? null;

/** What views do when they appear on their own. While the whole view moves, a second entrance would pop. */
const ENTRANCES = new Set(["forge-view-in", "forge-stagger-in", "forge-fade-in", "forge-rise-in"]);
function skipEntrances(area: Element) {
  for (const a of area.getAnimations?.({ subtree: true }) ?? []) {
    // Finished for good: switched off in CSS they would start again afterwards.
    if ("animationName" in a && ENTRANCES.has(a.animationName as string)) a.finish();
  }
}
/** Also for what arrives during the movement. */
function calm(area: Element, ms: number) {
  skipEntrances(area);
  // Once per frame, before it is painted: asking for the animations makes the browser lay out the page.
  let frame = 0;
  const arriving = new MutationObserver(() => {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      skipEntrances(area);
    });
  });
  arriving.observe(area, { childList: true, subtree: true });
  setTimeout(() => arriving.disconnect(), ms);
}

/** The tile of a project, if the reader sees it. */
function tileOf(projectId: string | null): HTMLElement | null {
  const main = shell();
  if (!main || !projectId) return null;
  const box = main.getBoundingClientRect();
  for (const el of main.querySelectorAll<HTMLElement>("[data-tile]")) {
    if (el.dataset.tile !== projectId) continue;
    const r = el.getBoundingClientRect();
    if (r.height && r.bottom > box.top && r.top < box.bottom) return el;
  }
  return null;
}

/** A movement on its way: `arrive` once the next view stands, `back` when the reader returns before that. */
interface Move {
  started: number;
  arrive(to: View): void;
  back(): void;
}

function slideOut(from: View, down: boolean): Move {
  const el = viewOf(from);
  const out = el?.animate({ opacity: 0, transform: `translateY(${down ? -10 : 10}px)` }, { duration: OUT_MS, easing: "ease-in", fill: "forwards" });
  return {
    started: performance.now(),
    arrive(to) {
      out?.cancel();
      slideIn(to, ORDER[to] > ORDER[from]);
    },
    back() {
      if (!out) return;
      out.onfinish = () => out.cancel();
      out.reverse();
    },
  };
}

/** The head leads, the content follows a little further behind. */
function slideIn(to: View, down: boolean) {
  const el = viewOf(to);
  if (!el) return;
  calm(el, IN_MS);
  const way = down ? 1 : -1;
  el.animate({ opacity: [0, 1] }, { duration: IN_MS * 0.6, easing: "ease-out" });
  el.animate({ transform: [`translateY(${14 * way}px)`, "none"] }, { duration: IN_MS, easing: EASE });
  inside(el, "data-page-body")?.animate({ transform: [`translateY(${22 * way}px)`, "none"] }, { duration: IN_MS + 80, easing: EASE });
}

/** A copy of an icon or a name that flies from its old place to its new one. */
function flyer(layer: HTMLElement, el: HTMLElement | null) {
  if (!el) return null;
  const from = el.getBoundingClientRect();
  if (!from.width) return null;
  const font = getComputedStyle(el);
  const copy = el.cloneNode(true) as HTMLElement;
  for (const mark of ["data-tile-icon", "data-tile-name", "data-open-icon", "data-open-name", "role", "title"]) copy.removeAttribute(mark);
  Object.assign(copy.style, {
    position: "absolute",
    // Outside of its container the copy would fall back to the class for narrow bars, which hides the name.
    display: font.display,
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    maxWidth: "none",
    overflow: "visible",
    whiteSpace: "nowrap",
    transformOrigin: "0 50%",
    font: font.font,
    letterSpacing: font.letterSpacing,
    color: font.color,
  });
  layer.append(copy);
  // Read now: the original may be gone when its copy takes off. Of words only the letters count, their boxes differ in height.
  const letters = el.textContent && !el.firstElementChild ? parseFloat(font.fontSize) : null;
  return (target: HTMLElement | null, ms: number) => {
    const to = target?.getBoundingClientRect();
    if (!target || !to?.width) {
      copy.animate({ opacity: 0 }, { duration: 140, fill: "forwards" });
      return;
    }
    const size = letters ? parseFloat(getComputedStyle(target).fontSize) / letters : to.width / from.width;
    const y = to.top + to.height / 2 - (from.top + from.height / 2);
    copy.animate({ transform: `translate(${to.left - from.left}px, ${y}px) scale(${size})` }, { duration: ms, easing: EASE, fill: "forwards" }).onfinish = () => copy.remove();
    // The real one waits until the copy has landed on it.
    target.animate({ opacity: [0, 0] }, { duration: ms });
  };
}

/** The panel that grows out of a tile or shrinks back into it, with the icon and the name on top. */
function openLayer(area: HTMLElement) {
  const box = area.getBoundingClientRect();
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.dataset.morphLayer = "";
  layer.className = "pointer-events-none fixed inset-0 z-30 overflow-hidden";
  const plate = document.createElement("div");
  plate.className = "absolute rounded-xl bg-surface";
  Object.assign(plate.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, transformOrigin: "0 0" });
  layer.append(plate);
  document.body.append(layer);
  const at = (r: DOMRect) => `translate(${r.left - box.left}px, ${r.top - box.top}px) scale(${r.width / box.width}, ${r.height / box.height})`;
  const gone = (ms: number, delay = 0) => {
    layer.animate({ opacity: 0 }, { duration: ms, delay, easing: "ease-out", fill: "forwards" }).onfinish = () => layer.remove();
  };
  return { layer, plate, at, gone };
}

/** Calls `then` with the element as soon as it is there, null when it takes too long. */
function whenThere(find: () => HTMLElement | null, then: (el: HTMLElement | null) => void) {
  const until = performance.now() + WAIT_MS;
  const look = () => {
    const el = find();
    if (el || performance.now() > until) then(el);
    else setTimeout(look, 16);
  };
  look();
}

function growOut(from: View, tile: HTMLElement, area: HTMLElement): Move {
  const { layer, plate, at, gone } = openLayer(area);
  const icon = flyer(layer, inside(tile, "data-tile-icon"));
  const name = flyer(layer, inside(tile, "data-tile-name"));
  const started = performance.now();
  plate.animate({ transform: [at(tile.getBoundingClientRect()), "none"] }, { duration: GROW_MS, easing: EASE });
  plate.animate({ opacity: [0, 1] }, { duration: 60 });
  const out = viewOf(from)?.animate({ opacity: 0 }, { duration: OUT_MS, fill: "forwards" });
  return {
    started,
    arrive(to) {
      out?.cancel();
      const el = viewOf(to);
      if (!el || to !== "workspace") {
        gone(120);
        slideIn(to, ORDER[to] > ORDER[from]);
        return;
      }
      calm(el, GROW_MS);
      // The panel has nearly grown before it dissolves into the workspace, which stays out of sight around it until then.
      const left = Math.max(0, GROW_MS * 0.55 - (performance.now() - started));
      el.animate({ opacity: [0, 1] }, { duration: 160, delay: left, easing: "ease-out", fill: "backwards" });
      whenThere(
        () => inside(el, "data-open-icon"),
        (there) => {
          icon?.(there, 300);
          name?.(inside(el, "data-open-name"), 300);
          // The copies still land on it.
          plate.animate({ opacity: 0 }, { duration: 220, delay: left, easing: "ease-out", fill: "forwards" });
          gone(60, Math.max(300, left + 220));
        },
      );
    },
    back() {
      out?.cancel();
      gone(120);
    },
  };
}

function shrinkBack(projectId: string | null, area: HTMLElement): Move {
  const { layer, plate, at, gone } = openLayer(area);
  const from = viewOf("workspace");
  const icon = flyer(layer, inside(from, "data-open-icon"));
  const name = flyer(layer, inside(from, "data-open-name"));
  plate.animate({ opacity: [0, 1] }, { duration: OUT_MS, easing: "ease-out" });
  const out = from?.animate({ opacity: 0 }, { duration: OUT_MS, fill: "forwards" });
  return {
    started: performance.now(),
    arrive(to) {
      out?.cancel();
      const tile = to === "projects" ? tileOf(projectId) : null;
      const el = viewOf(to);
      if (!tile || !el) {
        gone(120);
        slideIn(to, ORDER[to] > ORDER.workspace);
        return;
      }
      calm(el, GROW_MS);
      el.animate({ opacity: [0, 1] }, { duration: 200, easing: "ease-out" });
      plate.animate({ transform: at(tile.getBoundingClientRect()) }, { duration: GROW_MS, easing: EASE, fill: "forwards" });
      plate.animate({ opacity: 0 }, { duration: 180, delay: 100, easing: "ease-out", fill: "forwards" });
      icon?.(inside(tile, "data-tile-icon"), GROW_MS);
      name?.(inside(tile, "data-tile-name"), GROW_MS);
      gone(40, GROW_MS);
    },
    back() {
      out?.cancel();
      gone(120);
    },
  };
}

function leave(from: View, to: View, projectId: string | null): Move {
  const area = shell();
  const tile = to === "workspace" ? tileOf(projectId) : null;
  if (area && tile) return growOut(from, tile, area);
  if (area && from === "workspace" && to === "projects") return shrinkBack(projectId, area);
  return slideOut(from, ORDER[to] > ORDER[from]);
}

/** The view the main area shows: `view`, a short way out later when there is a movement between them. */
export function usePageMorph(view: View, projectId: string | null): View {
  const [shown, setShown] = useState(view);
  const project = useRef(projectId);
  const move = useRef<Move | null>(null);
  useLayoutEffect(() => {
    // Closing a project clears it; the way back still needs to know which one it was.
    if (projectId) project.current = projectId;
  }, [projectId]);
  useLayoutEffect(() => {
    if (view === shown) {
      if (!move.current) return;
      move.current.back();
      move.current = null;
      // Takes back a view that is being built already.
      setShown(view);
      return;
    }
    if (!canMorph()) {
      setShown(view);
      return;
    }
    // Another choice on the way out: the old view goes on leaving, only the target changes.
    move.current ??= leave(shown, view, project.current);
    // Built in slices (a React transition), so the window answers meanwhile. But every other update goes before a
    // transition, and a session that writes text has one in every frame: the old view was gone and the next one
    // did not come for seconds. So after a moment it is asked for without waiting its turn.
    const left = Math.max(0, OUT_MS - (performance.now() - move.current.started));
    const timer = setTimeout(() => startTransition(() => setShown(view)), left);
    const latest = setTimeout(() => setShown(view), left + SLICES_MS);
    return () => {
      clearTimeout(timer);
      clearTimeout(latest);
    };
    // `shown` follows from this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  useLayoutEffect(() => {
    move.current?.arrive(shown);
    move.current = null;
  }, [shown]);
  return shown;
}

/** Where everything marked `data-glide="<key>"` in `area` is right now, also in the middle of a movement. */
export function placesOf(area: HTMLElement): Map<string, DOMRect> {
  const places = new Map<string, DOMRect>();
  for (const el of area.querySelectorAll<HTMLElement>("[data-glide]")) if (!places.has(el.dataset.glide!)) places.set(el.dataset.glide!, el.getBoundingClientRect());
  return places;
}

const GLIDE = "forge-glide";

/**
 * Moves everything marked `data-glide` from its place in `before` to where it stands now; what is new fades in.
 * `delay`: waits at the old place first. `reshape`: what has another size now comes up once more.
 */
export function glideFrom(area: HTMLElement, before: ReadonlyMap<string, DOMRect>, { delay = 0, reshape = true }: { delay?: number; reshape?: boolean } = {}) {
  // An entrance still holds its element away from its place, and so does a movement that is not over yet.
  skipEntrances(area);
  const items = [...area.querySelectorAll<HTMLElement>("[data-glide]")];
  for (const el of items) for (const a of el.getAnimations?.() ?? []) if (a.id === GLIDE) a.cancel();
  const now = items.map((el) => ({ el, was: before.get(el.dataset.glide!), is: el.getBoundingClientRect() }));
  const shift = new Map<Element, { x: number; y: number }>();
  for (const { el, was, is } of now) if (was) shift.set(el, { x: was.left - is.left, y: was.top - is.top });
  const timing = { delay, fill: "backwards" as const, id: GLIDE };
  for (const { el, was, is } of now) {
    const seen = (r: DOMRect) => r.bottom > 0 && r.top < window.innerHeight;
    if (!seen(is) && !(was && seen(was))) continue;
    if (!was) {
      el.animate({ opacity: [0, 1] }, { ...timing, duration: 240, easing: "ease-out" });
      continue;
    }
    const own = shift.get(el)!;
    // A project moves along with its group, only the rest of the way is its own.
    const group = el.parentElement?.closest("[data-glide]");
    const taken = (group && shift.get(group)) || { x: 0, y: 0 };
    const x = own.x - taken.x;
    const y = own.y - taken.y;
    if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5) el.animate({ transform: [`translate(${x}px, ${y}px)`, "none"] }, { ...timing, duration: 380, easing: EASE });
    // What becomes another shape comes up at its place: scaled words would jump at the reader.
    if (reshape && (Math.abs(was.width - is.width) > 1 || Math.abs(was.height - is.height) > 1)) el.animate({ opacity: [0.3, 1] }, { ...timing, duration: 240, easing: "ease-out" });
  }
}

/**
 * Changes a layout so that everything marked `data-glide="<key>"` in `area` moves from its old place to the new
 * one. `settleMs`: for a change that does not render at once (query data), how long to wait for it.
 */
export function glide(area: HTMLElement | null, change: () => void, settleMs = 0) {
  if (!area || !canMorph()) return change();
  const before = placesOf(area);
  const play = () => glideFrom(area, before);
  if (!settleMs) {
    flushSync(change);
    play();
    return;
  }
  // The observer runs before the next picture: the new layout is never seen without its movement.
  const settled = new MutationObserver(() => {
    settled.disconnect();
    play();
  });
  settled.observe(area, { childList: true, subtree: true });
  setTimeout(() => settled.disconnect(), settleMs);
  change();
}
