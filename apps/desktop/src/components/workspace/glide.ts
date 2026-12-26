/** longer jumps (a long answer at once, coming back to a chat) are not glided: it would only be a blur of text */
const MAX_STEP = 480;
const GLIDE_MS = 360;
/** --ease-morph */
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * New content at the end of a chat pushes everything above it up at once. `glide` lets the rows travel that way
 * instead: they are in their new place already and start `by` pixels lower. Steps add up, so text that streams
 * in line by line is one movement. Runs on the compositor, without a layout per frame.
 */
export function glide(el: HTMLElement | null, by: number) {
  if (!el || by < 1 || by > MAX_STEP || typeof el.animate !== "function" || document.visibilityState !== "visible") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  el.animate([{ transform: `translateY(${by}px)` }, { transform: "none" }], { duration: GLIDE_MS, easing: EASE, composite: "add" });
}

/** Ends what still moves, e.g. before the rows are measured for another movement. */
export function endGlide(el: HTMLElement | null) {
  for (const a of el?.getAnimations?.() ?? []) a.cancel();
}
