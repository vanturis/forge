import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { goTo, navTargetAt } from "@/components/layout/nav";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormSkeleton, Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { SettingsSectionDef } from "./layout";
import { t } from "@/i18n";

export interface MenuGroup<Id extends string> {
  label: string | null;
  sections: ReadonlyArray<SettingsSectionDef<Id>>;
  /** makes the group a submenu with a heading to click: only the open one shows its sections */
  submenu?: { icon: ReactNode; open: boolean; onOpen: () => void };
}

const SIZE = "h-[min(56rem,92vh)] max-h-none w-[min(78rem,95vw)] max-w-none";

// Important: tailwind-merge does not know the own animations, so both classes stay and their order decides.
const NO_ENTRY = "data-[state=open]:animate-none!";
let skeletons = 0;

/** The window while its code still loads: same size and columns, so nothing jumps. */
export function MenuDialogSkeleton({ title, onClose }: { title: string; onClose: () => void }) {
  useEffect(() => {
    skeletons++;
    return () => void skeletons--;
  }, []);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={title} hideHeader className={SIZE}>
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-bg px-4 pt-5">
          <h2 className="px-1 text-title font-semibold tracking-tight">{title}</h2>
          <div aria-hidden className="mt-8 flex flex-col gap-4 px-1">
            {[60, 45, 70, 50, 65, 55, 40].map((w, i) => (
              <Skeleton key={i} className="h-4" style={{ width: `${w}%` }} />
            ))}
          </div>
        </aside>
        <main className="min-w-0 flex-1 px-8 pt-5">
          <Skeleton className="mb-9 h-5 w-40" />
          <FormSkeleton groups={2} label={title} />
        </main>
      </div>
    </Dialog>
  );
}

/**
 * The frame of the settings and the extensions: a large window over whatever is open, a menu on the
 * left, the chosen page on the right. Closing it leads back to the work.
 */
export function MenuDialog<Id extends string>({
  open,
  onClose,
  title,
  menuLabel,
  groups,
  current,
  onSelect,
  search,
  heading,
  hint,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  menuLabel: string;
  groups: ReadonlyArray<MenuGroup<Id>>;
  /** null: something other than a section shows (search results) */
  current: Id | null;
  onSelect: (id: Id) => void;
  search?: { query: string; onChange: (query: string) => void; placeholder: string; clear: string };
  heading: string;
  hint?: string;
  children: ReactNode;
}) {
  const field = useRef<HTMLInputElement>(null);
  // Taking the place of its skeleton the window is already there: a second entry would flash.
  const [replaces, setReplaces] = useState(() => open && skeletons > 0);
  if (!open && replaces) setReplaces(false);
  // The window opens with its page in place; only a page chosen afterwards rises in.
  const [seen, setSeen] = useState({ open, current, switched: false });
  if (seen.open !== open || seen.current !== current) setSeen({ open, current, switched: open && seen.open });
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) return;
        // Escape in a filled search field clears the search first.
        if (search?.query && document.activeElement === field.current) search.onChange("");
        else onClose();
      }}
      title={title}
      hideHeader
      className={cn(SIZE, replaces && NO_ENTRY)}
      overlayClassName={replaces ? NO_ENTRY : undefined}
      // The window lies over the sidebar, but it is one of its entries: a click on another one leads straight there.
      onPressOutside={(e) => {
        const press = e.detail.originalEvent;
        const target = press instanceof MouseEvent && press.button === 0 ? navTargetAt(press.clientX, press.clientY) : null;
        if (!target) return;
        e.preventDefault();
        goTo(target);
      }}
    >
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-bg">
          <div className="px-4 pb-3 pt-5">
            <h2 className="px-1 text-title font-semibold tracking-tight">{title}</h2>
            {search && <SearchField {...search} field={field} />}
          </div>
          <Menu groups={groups} current={current} onSelect={onSelect} label={menuLabel} />
        </aside>
        <main className="flex min-w-0 flex-1 flex-col">
          <header className="flex shrink-0 items-start justify-between gap-4 px-8 pb-4 pt-5">
            <div key={heading} className="min-w-0 animate-fade-in">
              <h3 className="truncate text-title font-semibold tracking-tight">{heading}</h3>
              {hint && <p className="mt-0.5 truncate text-small text-muted">{hint}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.ui.close}
              title={t.ui.close}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-2 text-muted transition-[color,background-color,transform] duration-120 hover:bg-surface-3 hover:text-fg active:scale-90"
            >
              <X className="h-4 w-4" />
            </button>
          </header>
          {/* Keyed per page: each starts at its top, its cards rise in one after the other. */}
          <div key={current ?? ""} className="min-h-0 flex-1 overflow-y-auto px-8 pb-8">
            <div className={cn("flex flex-col gap-6", seen.switched && "stagger")}>{children}</div>
          </div>
        </main>
      </div>
    </Dialog>
  );
}

function SearchField({ query, onChange, placeholder, clear, field }: { query: string; onChange: (query: string) => void; placeholder: string; clear: string; field: RefObject<HTMLInputElement | null> }) {
  return (
    <div className="relative mt-3">
      <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-subtle" />
      <Input ref={field} type="search" value={query} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="pl-8 pr-8 [&::-webkit-search-cancel-button]:hidden" />
      {query && (
        <button type="button" onClick={() => onChange("")} aria-label={clear} title={clear} className="absolute right-1.5 top-1.5 animate-fade-in rounded p-1 text-subtle hover:text-fg">
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

function Menu<Id extends string>({ groups, current, onSelect, label }: { groups: ReadonlyArray<MenuGroup<Id>>; current: Id | null; onSelect: (id: Id) => void; label: string }) {
  const nav = useRef<HTMLElement>(null);
  // Headings lie between the rows, so the mark behind the chosen one takes its place from the row itself.
  const [mark, setMark] = useState<{ top: number; inset: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const row = nav.current?.querySelector<HTMLElement>("[aria-current=page]");
    setMark(row ? { top: row.offsetTop, inset: row.offsetLeft, height: row.offsetHeight } : null);
    row?.scrollIntoView?.({ block: "nearest" });
  }, [current, groups]);
  return (
    <nav ref={nav} className={cn("relative flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-4", groups.some((g) => g.submenu) ? "gap-2" : "gap-4")} aria-label={label}>
      {mark && <span aria-hidden className="pointer-events-none absolute top-0 rounded-md bg-surface-3 shadow-xs transition-transform duration-200 ease-snappy" style={{ insetInline: mark.inset, height: mark.height, transform: `translateY(${mark.top}px)` }} />}
      {groups.map((g, i) => (
        // A submenu is a card of its own. It must stay unpositioned: the mark is placed from the nav.
        <div
          key={g.label ?? i}
          role="group"
          aria-label={g.label ?? undefined}
          className={g.submenu && cn("shrink-0 rounded-lg border p-1 transition-colors duration-200", g.submenu.open ? "border-border-strong bg-surface" : "border-border")}
        >
          {g.submenu && (
            <button
              type="button"
              onClick={g.submenu.onOpen}
              aria-expanded={g.submenu.open}
              className={cn(
                "flex h-9 w-full items-center gap-2.5 rounded-md px-2 text-left text-body font-semibold transition-[color,background-color,transform] duration-120 active:scale-[0.98]",
                g.submenu.open ? "text-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
              )}
            >
              <span className="grid h-5 w-5 shrink-0 place-items-center">{g.submenu.icon}</span>
              <span className="min-w-0 flex-1 truncate">{g.label}</span>
              <ChevronRight aria-hidden className={cn("h-3.5 w-3.5 shrink-0 text-subtle transition-transform duration-200 ease-snappy", g.submenu.open && "rotate-90")} />
            </button>
          )}
          {g.label && !g.submenu && <div className="px-2.5 pb-1 text-small font-medium text-subtle">{g.label}</div>}
          {(!g.submenu || g.submenu.open) && g.sections.map((x) => {
            const active = x.id === current;
            return (
              <button
                key={x.id}
                type="button"
                onClick={() => onSelect(x.id)}
                aria-current={active ? "page" : undefined}
                title={x.hint}
                className={cn(
                  "relative flex h-8 w-full items-center rounded-md text-left text-body font-medium transition-[color,background-color,transform] duration-120 active:scale-[0.98]",
                  g.submenu ? "animate-fade-in gap-3 px-2.5" : "gap-2.5 px-2.5",
                  active ? "text-fg [&>svg]:text-accent" : "text-muted hover:bg-surface-2 hover:text-fg",
                )}
              >
                <x.Icon className="h-4 w-4 shrink-0 transition-colors duration-200" />
                <span className="min-w-0 truncate">{x.label}</span>
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
