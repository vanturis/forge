import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import * as T from "@radix-ui/react-tabs";
import { PixelPick } from "@/components/ui/pixel-pick";
import { cn } from "@/lib/utils";

export interface AreaTab<V extends string> {
  value: V;
  label: string;
  /** in the menu of a narrow bar; the row itself shows words only */
  icon?: ReactNode;
  /** a number or a dot after the word */
  mark?: ReactNode;
}

/** The areas of the open project as plain words; a plate with embers lies behind the open one and slides along to the next. */
export function AreaTabs<V extends string>({ value, onChange, tabs, label }: { value: V; onChange: (v: V) => void; tabs: AreaTab<V>[]; label: string }) {
  const list = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; w: number } | null>(null);
  const [settled, setSettled] = useState(false);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const measure = () => {
      const tab = el.querySelector<HTMLElement>('[data-state="active"]');
      setAt((was) => (!tab ? null : was?.x === tab.offsetLeft && was.w === tab.offsetWidth ? was : { x: tab.offsetLeft, w: tab.offsetWidth }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    for (const tab of el.querySelectorAll('[role="tab"]')) ro.observe(tab);
    return () => ro.disconnect();
  }, [value, tabs.length]);
  // The first place is taken without sliding in from the left.
  useLayoutEffect(() => {
    if (!at || settled) return;
    const id = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(id);
  }, [at, settled]);
  return (
    <T.Root value={value} onValueChange={(v) => onChange(v as V)} className="contents">
      <T.List ref={list} aria-label={label} className="relative flex h-9 items-center">
        {at && <PixelPick pick={value} className={cn("left-0 top-0.5 h-8 rounded-md", settled && "transition-[transform,width] duration-400 ease-morph")} style={{ width: at.w, transform: `translateX(${at.x}px)` }} />}
        {tabs.map((tab) => (
          <T.Trigger
            key={tab.value}
            value={tab.value}
            // A clicked tab would keep the focus and later show a ring; detail is 0 for the keyboard.
            onClick={(e) => e.detail > 0 && e.currentTarget.blur()}
            className="relative flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-body text-muted transition-colors duration-200 hover:text-fg data-[state=active]:text-fg"
          >
            {tab.label}
            {tab.mark}
          </T.Trigger>
        ))}
      </T.List>
    </T.Root>
  );
}
