import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { defaultRangeExtractor, type Range } from "@tanstack/react-virtual";
import type { ChatItem } from "./chat-items";

/** rows measured in one go; each step has to fit between two pictures */
const STEP = 6;
/** That many rows above the reader are enough: further up it goes on once they get there. */
const REACH = 400;
/** a scroll that has just ended may go on */
const REST_MS = 250;

/** Height of a row before it was built, near enough that the scrollbar hardly moves once it is known. */
export function estimateRow(item: ChatItem | undefined): number {
  if (!item) return 48;
  const lines = (text: string) => text.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 130)), 0);
  if (item.kind === "assistant") return 18 + lines(item.text) * 25;
  if (item.kind === "user") return 58 + lines(item.text) * 27;
  if (item.kind === "tool") return 62;
  return 34;
}

/**
 * Scrolling up into rows never built before corrected the position with every single one: the wheel lost its
 * momentum and the text jumped. So the rows above the visible ones are built and measured a few at a time while
 * nothing else happens; when the reader gets there their heights are known.
 */
export function useMeasureAhead(scroller: RefObject<HTMLElement | null>, items: readonly ChatItem[], on: boolean) {
  const [ahead, setAhead] = useState<{ from: number; to: number } | null>(null);
  /** true while the content grows only because rows above were measured */
  const measuring = useRef(false);
  const first = useRef(0);
  const latest = useRef(items);
  useLayoutEffect(() => {
    latest.current = items;
  }, [items]);
  const rangeExtractor = useCallback(
    (range: Range) => {
      const rows = defaultRangeExtractor(range);
      first.current = rows[0] ?? 0;
      if (!ahead) return rows;
      const extra: number[] = [];
      for (let i = ahead.from; i < Math.min(ahead.to, first.current); i++) extra.push(i);
      return [...extra, ...rows];
    },
    [ahead],
  );
  const oldest = items[0]?.key;
  useEffect(() => {
    const el = scroller.current;
    if (!on || !el || typeof requestIdleCallback !== "function") return;
    const known = new Set<string>();
    let handle = 0;
    let timer = 0;
    let moved = 0;
    const onScroll = () => {
      // The end that is held while rows are measured is no scrolling of the reader.
      if (!measuring.current) moved = performance.now();
    };
    const plan = () => {
      handle = requestIdleCallback(step);
    };
    const later = (ms: number) => {
      measuring.current = false;
      timer = window.setTimeout(plan, ms);
    };
    const step = () => {
      const rows = latest.current;
      if (performance.now() - moved < REST_MS || document.visibilityState !== "visible") return later(REST_MS);
      let to = Math.min(first.current, rows.length);
      const end = Math.max(0, to - REACH);
      while (to > end && known.has(rows[to - 1]!.key)) to--;
      if (to <= end) {
        setAhead(null);
        return later(1_000);
      }
      const from = Math.max(end, to - STEP);
      for (let i = from; i < to; i++) known.add(rows[i]!.key);
      measuring.current = true;
      setAhead({ from, to });
      plan();
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    later(REST_MS);
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelIdleCallback(handle);
      clearTimeout(timer);
      measuring.current = false;
      setAhead(null);
    };
  }, [on, oldest, scroller]);
  return { rangeExtractor, measuring };
}

