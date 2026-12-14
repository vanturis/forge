import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import * as T from "@radix-ui/react-tabs";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ACTIVE_TINT } from "./bar";
import { t as m } from "@/i18n";

export interface TabDef<V extends string> {
  value: V;
  label: string;
  icon?: ReactNode;
  badge?: ReactNode;
  /** Shows a close button next to the tab. It is a sibling of the trigger, so it never selects the tab. */
  onClose?: () => void;
  closeLabel?: string;
  /** Never shows its label, only the icon with the label as tooltip (the gear of the project settings). */
  iconOnly?: boolean;
}

export function TabBar<V extends string>({
  value,
  onChange,
  tabs,
  className,
  children,
  size = "md",
  fit = false,
  trailing,
  reserve = 0,
}: {
  value: V;
  onChange: (v: V) => void;
  tabs: TabDef<V>[];
  className?: string;
  children?: ReactNode;
  /** lg: the tools of the open project in its bar */
  size?: "md" | "lg";
  /**
   * The bar takes the free width of its row; when the labels do not fit, the tabs show only their
   * icons and the label as tooltip. The caller puts no spacer next to it. "hug": the tray stays as wide
   * as its tabs and only the room around it is the free width (the tools in the bar of a project).
   */
  fit?: boolean | "hug";
  /** With "hug": what follows the tray in the room it leaves (the session of the chat), and the width kept free for it. */
  trailing?: ReactNode;
  reserve?: number;
}) {
  const list = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const hug = fit === "hug";
  const [bar, setBar] = useState<{ x: number; w: number } | null>(null);
  /** the first position is set without sliding in from the left */
  const [settled, setSettled] = useState(false);
  const [compact, setCompact] = useState(false);
  const compactRef = useRef(false);
  /** Width the tabs need with labels, from the last time the labels were shown. */
  const fullWidth = useRef(0);

  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const measure = () => {
      if (fit) {
        if (!compactRef.current) fullWidth.current = contentWidth(el);
        // Hugging, the tray is as wide as its tabs; the room is its wrapper, less the tray's padding and border.
        const next = hug ? fullWidth.current + TRAY_CHROME + reserve > (room.current?.clientWidth ?? 0) : fullWidth.current > el.clientWidth;
        if (next !== compactRef.current) {
          compactRef.current = next;
          setCompact(next);
          return;
        }
      }
      const active = el.querySelector<HTMLElement>('[role="tab"][data-state="active"]');
      // The pill also covers the close button of its tab, a sibling of the trigger.
      const close = active?.nextElementSibling instanceof HTMLElement && active.nextElementSibling.dataset.tabClose !== undefined ? active.nextElementSibling : null;
      const next = active ? { x: active.offsetLeft, w: close ? close.offsetLeft + close.offsetWidth + 2 - active.offsetLeft : active.offsetWidth } : null;
      setBar((prev) => (prev && next && prev.x === next.x && prev.w === next.w ? prev : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (room.current) ro.observe(room.current);
    // With fit the bar keeps the width of its row, so a tab that grows later (the web font loads, a badge
    // appears) does not resize it, and the indicator would stay under the old position.
    for (const tab of Array.from(el.querySelectorAll('[role="tab"]'))) ro.observe(tab);
    return () => ro.disconnect();
  }, [value, tabs, fit, hug, compact, reserve]);

  useLayoutEffect(() => {
    if (!bar || settled) return;
    const id = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(id);
  }, [bar, settled]);

  const tray = (
      <T.List
        ref={list}
        // One look for every tab row: a rounded tray, the active tab tinted orange.
        // 36px high with its border (34px with size md), the height of the controls next to it.
        className={cn("relative flex items-center gap-0.5 rounded-md border border-border bg-surface-2/50 p-0.5 shadow-xs", fit && "overflow-hidden", fit && (hug ? "shrink-0" : "min-w-0 flex-1"), className)}
      >
        {tabs.map((t) => (
          <Fragment key={t.value}>
            <T.Trigger
              value={t.value}
              // A clicked tab would keep the focus, and the next shortcut or a dialog closed with Escape
              // turns that into a visible focus ring. detail is 0 for clicks from the keyboard.
              onClick={(e) => e.detail > 0 && e.currentTarget.blur()}
              title={compact || t.iconOnly ? t.label : undefined}
              aria-label={compact || t.iconOnly ? t.label : undefined}
              className={cn(
                "group relative z-[1] inline-flex shrink-0 items-center whitespace-nowrap rounded-full text-muted transition-[color,transform] duration-120 hover:text-fg focus-visible:bg-surface-2 focus-visible:text-fg focus-visible:outline-none active:scale-[0.97] data-[state=active]:text-fg data-[state=active]:[&>svg]:text-accent",
                "rounded-sm text-body",
                size === "lg" ? "h-[30px] gap-2 px-3" : "h-7 gap-1.5 px-2.5",
                t.onClose && "pr-1",
              )}
            >
              {t.icon}
              {(compact || t.iconOnly) && t.icon ? null : size === "lg" ? (
                // The active tab is bold; an invisible bold copy keeps the width, so the neighbours do not move.
                <span className="inline-grid">
                  <span className="col-start-1 row-start-1 group-data-[state=active]:font-medium">{t.label}</span>
                  <span aria-hidden className="invisible col-start-1 row-start-1 font-medium">
                    {t.label}
                  </span>
                </span>
              ) : (
                t.label
              )}
              {t.badge}
            </T.Trigger>
            {t.onClose && (
              <button
                type="button"
                data-tab-close
                onClick={t.onClose}
                aria-label={t.closeLabel ?? m.ui.closeTab(t.label)}
                title={t.closeLabel ?? m.ui.closeTab(t.label)}
                className="relative z-[1] -ml-1 mr-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-subtle transition-[color,background-color,transform] duration-120 hover:bg-border-strong hover:text-fg active:scale-90"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </Fragment>
        ))}
        {children}
        {bar && (
          <span
            aria-hidden
            data-tab-indicator
            // A pill behind the active tab; it slides and resizes to the next one.
            className={cn("pointer-events-none absolute inset-y-0.5 left-0 rounded-sm", ACTIVE_TINT, settled && "transition-[transform,width] duration-200 ease-snappy")}
            style={{ width: bar.w, transform: `translateX(${bar.x}px)` }}
          />
        )}
      </T.List>
  );
  return (
    <T.Root value={value} onValueChange={(v) => onChange(v as V)} className="contents">
      {hug ? (
        // Never narrower than its tabs as icons: what sits next to it gives way first.
        <div ref={room} data-tab-room className="flex flex-1 items-center gap-1.5" style={{ minWidth: tabs.length * 42 + 6 + Math.round(reserve / 2) }}>
          {tray}
          {trailing}
        </div>
      ) : (
        tray
      )}
    </T.Root>
  );
}

/** padding and border of the tray on the right of its last tab */
const TRAY_CHROME = 6;

/** Right edge of the last entry: what the tabs need, also while they overflow the bar. */
function contentWidth(list: HTMLElement): number {
  let right = 0;
  for (const c of Array.from(list.children)) {
    if (c instanceof HTMLElement && c.dataset.tabIndicator === undefined) right = Math.max(right, c.offsetLeft + c.offsetWidth);
  }
  return Math.ceil(right);
}
