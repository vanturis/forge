import { useEffect, useRef, type RefObject } from "react";

/** Time in which the caret covers about two thirds of the way that is left. It follows, it does not start and stop with every letter. */
const FOLLOW_MS = 26;
/** Further than this (a click, a long paste) it is simply there. */
const MAX_GLIDE = 160;
/** A longer text is not laid out a second time for the caret. */
const MAX_TEXT = 6000;
/** Right-to-left text: only the browser knows where the caret stands. */
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;

/** Which letter of the text says where the caret stands, and on which side of it. */
export function caretAnchor(text: string, at: number): { index: number; side: "left" | "right" } {
  const next = text[at];
  const prev = text[at - 1];
  if (next !== undefined && next !== "\n") return { index: at, side: "left" };
  if (prev !== undefined && prev !== "\n") return { index: at - 1, side: "right" };
  // An empty line: its own line break, or the mark behind the text.
  return { index: at, side: "left" };
}

/** The next place on the way from `x` to `target`, `ms` later; right at it once nothing is to be seen any more. */
export function follow(x: number, target: number, ms: number): number {
  const next = target + (x - target) * Math.exp(-ms / FOLLOW_MS);
  return Math.abs(next - target) < 0.25 ? target : next;
}

interface Parts {
  field: HTMLTextAreaElement;
  /** laid out like the field, never seen: places can only be read from ordinary text */
  copy: HTMLElement;
  caret: HTMLElement;
  /** the colored copy that shows the text in place of the field, while there is one */
  mirror: () => HTMLElement | null;
}

/**
 * A caret that glides. What is typed at the end of a line comes out from behind it, sharp from the first moment;
 * the browser's own caret jumps and lets letters pop up. Where the place is not certain, the browser's stays.
 */
export function attachCaret({ field, copy, caret, mirror }: Parts): { update: () => void; detach: () => void } {
  const range = document.createRange();
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let last = 0;
  let composing = false;
  let x = 0;
  let target = 0;
  /** where the line begins and how high it is; null: not on screen */
  let line: { y: number; height: number; right: number } | null = null;
  /** nothing stands behind the caret in its line, so what is new can come out from behind it */
  let reveal = false;

  const clip = (value: string) => {
    field.style.clipPath = value;
    const el = mirror();
    if (el) el.style.clipPath = value;
  };
  const draw = () => {
    if (!line) return;
    caret.style.transform = `translate(${x}px, ${line.y}px)`;
    const { y, height, right } = line;
    // Everything but the piece of the line the caret has not reached yet.
    if (reveal && x < target) clip(`polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${x + 1}px ${y}px, ${right}px ${y}px, ${right}px ${y + height}px, ${x + 1}px ${y + height}px, ${x + 1}px ${y}px)`);
    else clip("");
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };
  const step = (now: number) => {
    x = follow(x, target, Math.min(40, Math.max(1, now - last)));
    last = now;
    draw();
    frame = x === target ? 0 : requestAnimationFrame(step);
  };
  /** back to the browser's caret */
  const release = () => {
    stop();
    clip("");
    line = null;
    caret.hidden = true;
    field.style.caretColor = "";
  };

  const place = () => {
    const text = field.value;
    const at = field.selectionStart;
    if (document.activeElement !== field || composing || at !== field.selectionEnd || text.length > MAX_TEXT || RTL.test(text)) return null;
    const shown = `${text}\u200b`;
    if (copy.textContent !== shown) copy.textContent = shown;
    const node = copy.firstChild;
    if (!node || !range.getClientRects) return null;
    const { index, side } = caretAnchor(text, at);
    range.setStart(node, index);
    range.setEnd(node, index + 1);
    const rects = range.getClientRects();
    const rect = rects[side === "left" ? 0 : rects.length - 1];
    if (!rect?.height) return null;
    const box = copy.getBoundingClientRect();
    const right = field.clientWidth;
    // Blanks at the end of a full line hang over its edge; the caret waits there.
    const edge = right - parseFloat(getComputedStyle(field).paddingRight);
    return { x: Math.min(rect[side] - box.left, edge), y: rect.top - box.top + copy.scrollTop - field.scrollTop, height: rect.height, right, open: text[at] === undefined || text[at] === "\n" };
  };

  const update = () => {
    const next = place();
    if (!next) return release();
    const same = line !== null && Math.abs(line.y - next.y) < 2;
    if (same && next.x === target) return;
    const jump = !same || still?.matches || Math.abs(next.x - x) > MAX_GLIDE;
    line = { y: next.y, height: next.height, right: next.right };
    target = next.x;
    reveal = next.open;
    caret.hidden = false;
    caret.style.height = `${next.height}px`;
    // Another name for the same animation: it blinks again only after a pause.
    caret.dataset.beat = caret.dataset.beat === "a" ? "b" : "a";
    field.style.caretColor = "transparent";
    if (jump) {
      stop();
      x = target;
    } else if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
    draw();
  };
  const snap = () => {
    line = null;
    update();
  };
  const onSelection = () => {
    if (document.activeElement === field) update();
  };
  const onComposition = (e: Event) => {
    composing = e.type === "compositionstart";
    update();
  };

  document.addEventListener("selectionchange", onSelection);
  field.addEventListener("select", onSelection);
  field.addEventListener("keyup", onSelection);
  field.addEventListener("pointerup", onSelection);
  field.addEventListener("focus", snap);
  field.addEventListener("scroll", snap);
  field.addEventListener("blur", release);
  field.addEventListener("compositionstart", onComposition);
  field.addEventListener("compositionend", onComposition);
  // Another width breaks the lines elsewhere.
  const resized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(onSelection);
  resized?.observe(field);
  release();
  update();
  return {
    update,
    detach: () => {
      release();
      resized?.disconnect();
      document.removeEventListener("selectionchange", onSelection);
      field.removeEventListener("select", onSelection);
      field.removeEventListener("keyup", onSelection);
      field.removeEventListener("pointerup", onSelection);
      field.removeEventListener("focus", snap);
      field.removeEventListener("scroll", snap);
      field.removeEventListener("blur", release);
      field.removeEventListener("compositionstart", onComposition);
      field.removeEventListener("compositionend", onComposition);
    },
  };
}

/** The gliding caret of the composer. Call it after the effect that sets the height of the field: it reads places. */
export function useSmoothCaret(field: RefObject<HTMLTextAreaElement | null>, mirror: RefObject<HTMLElement | null>, text: string) {
  const copy = useRef<HTMLDivElement>(null);
  const caret = useRef<HTMLSpanElement>(null);
  const attached = useRef<ReturnType<typeof attachCaret> | null>(null);
  useEffect(() => {
    if (!field.current || !copy.current || !caret.current) return;
    const own = attachCaret({ field: field.current, copy: copy.current, caret: caret.current, mirror: () => mirror.current });
    attached.current = own;
    return () => own.detach();
  }, [field, mirror]);
  useEffect(() => attached.current?.update(), [text]);
  return { copy, caret };
}
