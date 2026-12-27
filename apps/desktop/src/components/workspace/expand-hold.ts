import { useEffect, useMemo, useRef, type MouseEvent, type RefObject } from "react";
import type { FollowState } from "./follow";

/** Longer than a card takes to open or close (Collapse). */
const HOLD_MS = 400;
/** Room kept above a card that scrolls into view: the faded top of the thread. */
const TOP_ROOM = 96;
const BOTTOM_ROOM = 16;

interface Options {
  /** Height at the bottom of the scroll area that something else covers (the composer). */
  covered?: () => number;
  /** Runs after every change of the card's height, before the picture is drawn. */
  onStep?: () => void;
  /** false: leave the scroll position alone */
  reveal?: boolean;
  onStart?: () => void;
  onEnd?: (atEnd: boolean) => void;
}

/**
 * A card the user opens or closes is not new content: following the end would pull it away under the pointer, once
 * per frame of its movement. While it moves its first line stays where it is, and the area only scrolls as far as
 * the opened card needs to be seen. Ends by following again if the end is still on screen.
 */
export function useExpandHold(scrollRef: RefObject<HTMLElement | null>, follow: FollowState, options: Options) {
  const opts = useRef(options);
  useEffect(() => {
    opts.current = options;
  });
  const hold = useMemo(() => {
    let stop: (() => void) | null = null;
    const start = (card: HTMLElement) => {
      stop?.();
      follow.unpin();
      const step = () => {
        const el = scrollRef.current;
        const o = opts.current;
        o.onStep?.();
        if (!el || o.reveal === false || !card.isConnected) return;
        const area = el.getBoundingClientRect();
        const box = card.getBoundingClientRect();
        const hidden = box.bottom + BOTTOM_ROOM - (area.bottom - (o.covered?.() ?? 0));
        const by = Math.min(hidden, box.top - area.top - TOP_ROOM);
        if (by > 0) el.scrollTop += by;
      };
      const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(step);
      ro?.observe(card);
      const timer = setTimeout(() => {
        stop?.();
        const el = scrollRef.current;
        if (el) opts.current.onEnd?.(follow.settle(el.scrollTop, el.scrollHeight, el.clientHeight));
      }, HOLD_MS);
      stop = () => {
        ro?.disconnect();
        clearTimeout(timer);
        stop = null;
      };
      opts.current.onStart?.();
    };
    return {
      active: () => stop !== null,
      cancel: () => stop?.(),
      onClickCapture: (e: MouseEvent) => {
        const button = (e.target as Element).closest?.("button[aria-expanded]:not([aria-haspopup])");
        const card = button?.closest<HTMLElement>("[data-index]") ?? button?.closest<HTMLElement>("[data-chat-row]");
        if (card) start(card);
      },
    };
  }, [scrollRef, follow]);
  useEffect(() => hold.cancel, [hold]);
  return hold;
}
