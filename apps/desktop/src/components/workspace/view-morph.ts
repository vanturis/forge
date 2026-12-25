/**
 * The change between two shapes of the chat (the whole chat and the focus view, a turn's work folded and
 * open) as one movement: what stays glides to its new place, tool cards shrink into the line that stands
 * for them or grow out of it. The rows before the change are kept as copies in a layer over the thread;
 * React and the virtual list only ever know the new rows.
 *
 * Rows carry `data-morph` with the keys they stand for (a line of work: its tool calls) and
 * `data-morph-kind`. Two rows with the same kind and first key are the same row.
 */

const MOVE_MS = 560;
/** a spring that settles without bouncing back visibly */
const SPRING = "cubic-bezier(0.22, 1, 0.36, 1)";
const STAGGER_MS = 22;
const MAX_STAGGER_MS = 180;

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface ShotRow {
  keys: string[];
  kind: string;
  box: Box;
  /** the text inside, which moves on its own when the row has a gutter in one shape and none in the other */
  text: Box | null;
  /** the bubble around a prompt */
  bubble: { box: Box; background: string; radius: string } | null;
  ghost: HTMLElement;
}

export interface Shot {
  rows: ShotRow[];
  scrolled: boolean;
}

type Listener = () => void;
const listeners = new Set<Listener>();

/** An open thread takes its picture here, right before the view changes. */
export function onBeforeViewChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function announceViewChange() {
  for (const l of listeners) l();
}

const canMorph = () => typeof Element.prototype.animate === "function" && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches && document.visibilityState === "visible";

const relative = (el: Element, host: DOMRect): Box => {
  const r = el.getBoundingClientRect();
  return { left: r.left - host.left, top: r.top - host.top, width: r.width, height: r.height };
};

function rowsIn(scroller: HTMLElement): HTMLElement[] {
  const view = scroller.getBoundingClientRect();
  return Array.from(scroller.querySelectorAll<HTMLElement>("[data-morph]")).filter((el) => {
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.bottom > view.top && r.top < view.bottom;
  });
}

const keysOf = (el: HTMLElement) => (el.dataset.morph ?? "").split(" ").filter(Boolean);

/** The rows on screen; null where nothing should move (reduced motion, window hidden). */
export function captureRows(scroller: HTMLElement | null): Shot | null {
  if (!scroller || !canMorph()) return null;
  const host = scroller.getBoundingClientRect();
  return {
    scrolled: scroller.hasAttribute("data-scrolled"),
    rows: rowsIn(scroller).map((el) => {
      const text = el.querySelector("[data-morph-text]");
      const bubble = el.querySelector<HTMLElement>("[data-message-box]");
      const style = bubble && getComputedStyle(bubble);
      return {
        keys: keysOf(el),
        kind: el.dataset.morphKind ?? "",
        box: relative(el, host),
        text: text && relative(text, host),
        bubble: bubble && style && { box: relative(bubble, host), background: style.backgroundColor, radius: style.borderTopLeftRadius },
        ghost: el.cloneNode(true) as HTMLElement,
      };
    }),
  };
}

/** For every new row: the old row it was before, or the one it comes out of. */
export function matchRows(before: ReadonlyArray<{ keys: string[]; kind: string }>, after: ReadonlyArray<{ keys: string[]; kind: string }>) {
  const same = new Map<number, number>();
  /** new row → old row that stood for it */
  const from = new Map<number, number>();
  /** old row → new row that stands for it now */
  const into = new Map<number, number>();
  const taken = new Set<number>();
  after.forEach((a, i) => {
    const j = before.findIndex((b, n) => !taken.has(n) && b.kind === a.kind && b.keys[0] === a.keys[0]);
    if (j < 0) return;
    same.set(i, j);
    taken.add(j);
  });
  after.forEach((a, i) => {
    if (same.has(i)) return;
    const j = before.findIndex((b) => b.keys.some((k) => a.keys.includes(k)));
    if (j >= 0) from.set(i, j);
  });
  before.forEach((b, j) => {
    if (taken.has(j)) return;
    const i = after.findIndex((a) => a.keys.some((k) => b.keys.includes(k)));
    if (i >= 0) into.set(j, i);
  });
  return { same, from, into };
}

const shift = (from: Box, to: Box) => `translate(${from.left - to.left}px, ${from.top - to.top}px)`;

/**
 * Plays the movement from the picture to the rows that are there now. `settle` puts the scroll position
 * right; it runs again once the new rows are measured. Returns a function that ends it at once.
 */
export function playMorph(scroller: HTMLElement, content: HTMLElement, shot: Shot, settle: () => void): () => void {
  const host = scroller.parentElement;
  if (!host) return () => {};
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  layer.className = "chat-fade-top pointer-events-none absolute inset-0 z-10 overflow-hidden";
  layer.toggleAttribute("data-scrolled", shot.scrolled);
  for (const row of shot.rows) {
    Object.assign(row.ghost.style, { position: "absolute", left: `${row.box.left}px`, top: `${row.box.top}px`, width: `${row.box.width}px`, height: `${row.box.height}px`, animation: "none", transition: "none" });
    delete row.ghost.dataset.morph;
    layer.append(row.ghost);
  }
  host.append(layer);
  // Until the virtual list has measured its new rows the copies stand exactly where the old ones were.
  content.style.opacity = "0";

  const animations: Animation[] = [];
  const plates: HTMLElement[] = [];
  let frame = 0;
  let timer = 0;
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    for (const a of animations) a.cancel();
    for (const p of plates) {
      if (p.parentElement) p.parentElement.style.backgroundColor = "";
      p.remove();
    }
    layer.remove();
    content.style.opacity = "";
  };
  const run = (el: Element, frames: Keyframe[], options: KeyframeAnimationOptions = {}) => {
    animations.push(el.animate(frames, { duration: MOVE_MS, easing: SPRING, fill: "backwards", ...options }));
  };
  const fadeGhost = (el: Element, to: Keyframe, options: KeyframeAnimationOptions) => run(el, [{ opacity: 1 }, { opacity: 0, ...to }], { fill: "both", ...options });

  const start = () => {
    settle();
    const hostBox = scroller.getBoundingClientRect();
    const rows = rowsIn(scroller).map((el) => ({ el, keys: keysOf(el), kind: el.dataset.morphKind ?? "", box: relative(el, hostBox) }));
    const { same, from, into } = matchRows(shot.rows, rows);
    content.style.opacity = "";
    layer.toggleAttribute("data-scrolled", scroller.scrollTop > 0);

    let fresh = 0;
    rows.forEach((row, i) => {
      const old = shot.rows[same.get(i) ?? -1];
      if (old) {
        const text = row.el.querySelector<HTMLElement>("[data-morph-text]");
        const now = text && relative(text, hostBox);
        const moving = text && now && old.text ? { el: text, from: old.text, to: now } : { el: row.el, from: old.box, to: row.box };
        // Same line breaks: the text itself glides. Otherwise the old and the new setting cross over on the way.
        const reflowed = Math.abs(moving.from.height - moving.to.height) > 2;
        run(moving.el, [{ transform: shift(moving.from, moving.to), ...(reflowed ? { opacity: 0 } : {}) }, { transform: "none", ...(reflowed ? { opacity: 1 } : {}) }]);
        const bubble = row.el.querySelector<HTMLElement>("[data-message-box]");
        const ghostBubble = old.ghost.querySelector<HTMLElement>("[data-message-box]") ?? (old.ghost.matches("[data-message-box]") ? old.ghost : null);
        if (bubble && old.bubble) {
          ghostBubble?.style.setProperty("background", "none");
          ghostBubble?.style.setProperty("box-shadow", "none");
          morphBubble(bubble, old.bubble, relative(bubble, hostBox));
        }
        fadeGhost(old.ghost, { transform: `translate(${moving.to.left - moving.from.left}px, ${moving.to.top - moving.from.top}px)` }, { duration: reflowed ? 260 : 140, easing: reflowed ? SPRING : "ease-out" });
        return;
      }
      const source = shot.rows[from.get(i) ?? -1];
      const delay = Math.min(MAX_STAGGER_MS, fresh++ * STAGGER_MS);
      if (source && row.keys.length <= source.keys.length) {
        // Out of the line that stood for it.
        const low = Math.max(0, row.box.height - source.box.height);
        run(row.el, [{ transform: shift(source.box, row.box), clipPath: `inset(0 0 ${low}px 0 round 8px)`, opacity: 0 }, { opacity: 1, offset: 0.45 }, { transform: "none", clipPath: "inset(0 0 0 0 round 8px)", opacity: 1 }], { delay });
      } else {
        run(row.el, [{ transform: "translateY(10px)", opacity: 0 }, { transform: "none", opacity: 1 }], { delay: 110 + delay, duration: 380 });
      }
    });

    const seen = new Set(same.values());
    let leaving = 0;
    shot.rows.forEach((row, j) => {
      if (seen.has(j)) return;
      const target = rows[into.get(j) ?? -1];
      const delay = Math.min(MAX_STAGGER_MS, leaving++ * STAGGER_MS);
      if (target && target.keys.length >= row.keys.length) {
        // Into the line that stands for it now.
        const low = Math.max(0, row.box.height - target.box.height);
        run(row.ghost, [{ transform: "none", clipPath: "inset(0 0 0 0 round 8px)", opacity: 1 }, { opacity: 0.7, offset: 0.3 }, { transform: shift(target.box, row.box), clipPath: `inset(0 0 ${low}px 0 round 8px)`, opacity: 0 }], { delay, duration: 420, fill: "both" });
      } else {
        fadeGhost(row.ghost, { transform: "scale(0.985)" }, { duration: 180, easing: "ease-out" });
      }
    });
    timer = window.setTimeout(end, MOVE_MS + MAX_STAGGER_MS + 60);
  };

  /** The box of a prompt changes its shape on its own plate: scaling the element would squeeze its text. */
  const morphBubble = (bubble: HTMLElement, old: NonNullable<ShotRow["bubble"]>, now: Box) => {
    const style = getComputedStyle(bubble);
    const plate = document.createElement("span");
    plate.setAttribute("aria-hidden", "true");
    Object.assign(plate.style, { position: "absolute", zIndex: "-1", left: "0", top: "0", width: `${now.width}px`, height: `${now.height}px`, borderRadius: style.borderTopLeftRadius, background: style.backgroundColor });
    const background = style.backgroundColor;
    const radius = style.borderTopLeftRadius;
    bubble.prepend(plate);
    bubble.style.backgroundColor = "transparent";
    plates.push(plate);
    run(plate, [
      { left: `${old.box.left - now.left}px`, top: `${old.box.top - now.top}px`, width: `${old.box.width}px`, height: `${old.box.height}px`, borderRadius: old.radius, background: old.background },
      { left: "0px", top: "0px", width: `${now.width}px`, height: `${now.height}px`, borderRadius: radius, background },
    ]);
  };

  settle();
  // One frame for the list to follow the new scroll position, one for the heights of the rows it then shows.
  frame = requestAnimationFrame(() => {
    settle();
    frame = requestAnimationFrame(start);
  });
  // A window that stops painting must not leave the thread hidden.
  timer = window.setTimeout(end, 1500);
  return end;
}
