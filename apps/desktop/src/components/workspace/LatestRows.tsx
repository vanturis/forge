import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { scrollParent } from "@/lib/near-view";
import { t } from "@/i18n";

/** rows built at first and with every step further up */
const STEP = 40;
/** the next step is built this far before the reader gets there */
const AHEAD = "1200px 0px 0px 0px";

/**
 * A long list that is read from its end, inside a scroll area: only the last rows are built, the ones above
 * when the reader comes near them. Hundreds of steps of a subagent at once took the window's breath away.
 */
export function LatestRows<T extends { key: string }>({ items, children, className }: { items: readonly T[]; children: (item: T) => ReactNode; className?: string }) {
  /** the first row shown, by key: rows that arrive at the end do not push it out */
  const [first, setFirst] = useState<string | null>(() => items[Math.max(0, items.length - STEP)]?.key ?? null);
  const at = items.findIndex((x) => x.key === first);
  const from = at >= 0 ? at : Math.max(0, items.length - STEP);
  const list = useRef<HTMLDivElement>(null);
  /** height below the top edge before older rows came in, so that what is read stays where it is */
  const below = useRef<{ area: HTMLElement; rest: number } | null>(null);
  const older = useCallback(() => {
    const area = list.current && scrollParent(list.current);
    if (area) below.current = { area, rest: area.scrollHeight - area.scrollTop };
    setFirst(items[Math.max(0, from - STEP)]?.key ?? null);
  }, [items, from]);
  useLayoutEffect(() => {
    const b = below.current;
    below.current = null;
    if (b) b.area.scrollTop = b.area.scrollHeight - b.rest;
  }, [from]);

  const latest = useRef(older);
  useLayoutEffect(() => {
    latest.current = older;
  }, [older]);
  const more = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = more.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((seen) => seen.some((s) => s.isIntersecting) && latest.current(), { root: scrollParent(el), rootMargin: AHEAD });
    io.observe(el);
    return () => io.disconnect();
  }, [from]);

  return (
    <div ref={list} style={{ overflowAnchor: "none" }}>
      {from > 0 && (
        <div ref={more} className="mb-2 flex justify-center">
          <Button size="sm" variant="ghost" onClick={older}>
            <History className="h-3.5 w-3.5" /> {t.chat.task.earlierSteps(from)}
          </Button>
        </div>
      )}
      <div className={className}>{items.slice(from).map(children)}</div>
    </div>
  );
}
