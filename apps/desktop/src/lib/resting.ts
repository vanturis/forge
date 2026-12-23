import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "./rpc";

/** In the background for this long a window rests; a quick look into another program must not cost anything. */
const REST_AFTER_MS = 60_000;

/**
 * Tells the shell when this window rests: hidden (minimized) at once, without the focus after a
 * while. Then `release` lets go of what the page can load again, and the webview gives memory back
 * (resting.rs). Any use of the window ends it.
 */
export function startResting(release: () => void): () => void {
  let resting = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const apply = (on: boolean) => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (on === resting) return;
    resting = on;
    if (on) release();
    if (isTauri()) void invoke("set_window_resting", { resting: on }).catch(() => {});
  };
  const wake = () => apply(false);
  const check = () => {
    if (document.visibilityState === "hidden") apply(true);
    else if (document.hasFocus()) wake();
    // Visible again without the focus (restored behind another window): it is looked at, for now.
    else {
      wake();
      timer = setTimeout(() => apply(true), REST_AFTER_MS);
    }
  };
  // On a second screen it is read and scrolled without ever getting the focus.
  const onInput = () => {
    if (resting || timer) check();
  };
  const inputs = ["pointermove", "wheel"] as const;
  window.addEventListener("focus", wake);
  window.addEventListener("blur", check);
  document.addEventListener("visibilitychange", check);
  for (const type of inputs) window.addEventListener(type, onInput, { passive: true, capture: true });
  check();
  return () => {
    if (timer) clearTimeout(timer);
    window.removeEventListener("focus", wake);
    window.removeEventListener("blur", check);
    document.removeEventListener("visibilitychange", check);
    for (const type of inputs) window.removeEventListener(type, onInput, { capture: true });
  };
}
