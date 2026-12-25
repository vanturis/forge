import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { View } from "@/stores/ui";

/**
 * Movement between the views of the main area, with the browser's view transitions: a project's card
 * grows into its workspace and shrinks back, other views slide past each other in the order of the
 * sidebar. The store switches at once; only what the main area shows follows with the picture. Without
 * view transitions or with reduced motion the view simply changes.
 *
 * Marks in the markup: `data-shell` (main area), `data-view` (the view inside it), `data-tile="<project id>"` with `data-tile-icon` and
 * `data-tile-name` inside, `data-open-icon` / `data-open-name` (header of the open project).
 */

const ORDER: Record<View, number> = { home: 0, projects: 1, sessions: 2, report: 3, workspace: 4 };
/** How long the new view may take until its header is there; painting rests meanwhile. */
const WAIT_MS = 160;

export function canMorph(): boolean {
  return typeof document !== "undefined" && typeof document.startViewTransition === "function" && document.visibilityState === "visible" && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

const named = new Set<HTMLElement>();
function name(el: HTMLElement | null | undefined, as: string) {
  if (!el) return;
  el.style.setProperty("view-transition-name", as);
  named.add(el);
}
function clearNames() {
  for (const el of named) el.style.removeProperty("view-transition-name");
  named.clear();
}

/** What views do when they appear on their own. In a transition the picture already moves, a second entrance would pop. */
const ENTRANCES = new Set(["forge-view-in", "forge-stagger-in", "forge-fade-in", "forge-rise-in"]);
function skipEntrances() {
  for (const a of shell()?.getAnimations?.({ subtree: true }) ?? []) {
    if ("animationName" in a && ENTRANCES.has(a.animationName as string)) a.finish();
  }
}

let latest = 0;
/** One transition; `kind` picks its look in styles.css (`html[data-morph-page]`). */
async function run(kind: string, change: () => void | Promise<void>) {
  const me = ++latest;
  const root = document.documentElement;
  root.dataset.morphPage = kind;
  // Also for what arrives during the movement. Finished for good: switched off in CSS they would start again afterwards.
  const arriving = new MutationObserver(skipEntrances);
  const area = shell();
  if (area) arriving.observe(area, { childList: true, subtree: true });
  const transition = document.startViewTransition(async () => {
    await change();
    skipEntrances();
  });
  transition.ready.catch(() => {});
  await transition.finished.catch(() => {});
  arriving.disconnect();
  // A newer one has taken over the names and the look.
  if (me !== latest) return;
  clearNames();
  delete root.dataset.morphPage;
}

const shell = () => document.querySelector<HTMLElement>("[data-shell]");
const inside = (el: HTMLElement | null | undefined, mark: string) => el?.querySelector<HTMLElement>(`[${mark}]`);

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

function nameTile(tile: HTMLElement) {
  name(tile, "morph-shell");
  name(inside(tile, "data-tile-icon"), "morph-icon");
  name(inside(tile, "data-tile-name"), "morph-name");
}

async function until(there: () => boolean) {
  // Frames rest during the change, timers do not.
  for (let waited = 0; !there() && waited < WAIT_MS; waited += 10) await new Promise((r) => setTimeout(r, 10));
}

function nameWorkspace() {
  name(shell(), "morph-shell");
  name(inside(shell(), "data-open-icon"), "morph-icon");
  name(inside(shell(), "data-open-name"), "morph-name");
}

function morphPage(from: View, to: View, projectId: string | null, change: () => void) {
  clearNames();
  const tile = to === "workspace" ? tileOf(projectId) : null;
  if (tile) {
    nameTile(tile);
    return run("open", async () => {
      clearNames();
      change();
      await until(() => !!inside(shell(), "data-open-icon"));
      nameWorkspace();
    });
  }
  if (from === "workspace" && to === "projects") {
    nameWorkspace();
    return run("close", async () => {
      clearNames();
      change();
      await until(() => !!tileOf(projectId));
      const back = tileOf(projectId);
      if (back) nameTile(back);
      else name(shell(), "morph-shell");
    });
  }
  // Only the content moves, the panel around it stands still.
  const nameView = () => name(document.querySelector<HTMLElement>("[data-view], [data-page-loading]"), "morph-page");
  nameView();
  return run(ORDER[to] > ORDER[from] ? "down" : "up", async () => {
    clearNames();
    change();
    await until(() => !shell()?.querySelector("[data-page-loading]"));
    nameView();
  });
}

/** The view the main area shows: `view`, one captured picture later when there is a movement between them. */
export function usePageMorph(view: View, projectId: string | null): View {
  const [shown, setShown] = useState(view);
  const wanted = useRef(view);
  const project = useRef(projectId);
  useLayoutEffect(() => {
    // Closing a project clears it; the way back still needs to know which one it was.
    if (projectId) project.current = projectId;
  }, [projectId]);
  useLayoutEffect(() => {
    wanted.current = view;
    if (view === shown) return;
    if (!canMorph()) {
      setShown(view);
      return;
    }
    void morphPage(shown, view, project.current, () => flushSync(() => setShown(wanted.current)));
    // `shown` follows from this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  return shown;
}

/** Changes a layout so that everything marked `data-glide="<key>"` in `area` moves from its old place to the new one. `settleMs`: time a change needs that does not render at once (query data). */
export function glide(area: HTMLElement | null, change: () => void, settleMs = 0) {
  if (!area || !canMorph()) return change();
  clearNames();
  const ids = new Map<string, string>();
  const mark = () => {
    const seen = new Set<string>();
    for (const el of area.querySelectorAll<HTMLElement>("[data-glide]")) {
      const key = el.dataset.glide!;
      // A name must be there once.
      if (seen.has(key)) continue;
      seen.add(key);
      if (!ids.has(key)) ids.set(key, `glide-${ids.size}`);
      el.style.setProperty("view-transition-class", "glide");
      name(el, ids.get(key)!);
    }
  };
  mark();
  void run("glide", async () => {
    clearNames();
    flushSync(change);
    if (settleMs) await new Promise((r) => setTimeout(r, settleMs));
    mark();
  });
}
