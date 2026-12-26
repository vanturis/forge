import type { ReactNode } from "react";
import * as M from "@radix-ui/react-dropdown-menu";
import { Check, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { POPPER_MOTION } from "@/lib/motion";

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  hint?: string;
  /** a dot or the like behind the label */
  mark?: ReactNode;
  /** makes the entry a choice or a switch; a check marks it when true */
  checked?: boolean;
}

/** Name of the entries below it, with a line above. */
export interface MenuHeading {
  heading: string;
}

/** Box of every FORGE menu: the dropdowns and the right-click menu. */
export const MENU_CONTENT_CLASS = cn("z-50 min-w-48 max-w-80 rounded-xl border border-border bg-surface-2 p-1.5 shadow-xl", POPPER_MOTION);

export function MenuEntry({ item }: { item: MenuItem }) {
  return (
    <M.Item
      disabled={item.disabled}
      onSelect={item.onSelect}
      {...(item.checked === undefined ? {} : { role: "menuitemcheckbox", "aria-checked": item.checked })}
      className={cn(
        "flex min-h-8 cursor-default select-none items-center gap-2.5 rounded-md px-2.5 py-1.5 text-body outline-none data-[disabled]:opacity-40 data-[highlighted]:bg-surface-3",
        item.danger ? "text-danger" : "text-fg",
      )}
    >
      {item.icon}
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.mark}
      {item.hint && <span className="text-small text-subtle">{item.hint}</span>}
      {item.checked !== undefined && <Check aria-hidden className={cn("h-3.5 w-3.5 shrink-0 text-accent", !item.checked && "invisible")} />}
    </M.Item>
  );
}

/** Further entries behind one line of the menu. */
export interface SubMenu {
  label: string;
  icon?: ReactNode;
  hint?: string;
  items: MenuItem[];
}

function SubMenuEntry({ menu }: { menu: SubMenu }) {
  return (
    <M.Sub>
      <M.SubTrigger className="flex min-h-8 cursor-default select-none items-center gap-2.5 rounded-md px-2.5 py-1.5 text-body text-fg outline-none data-[highlighted]:bg-surface-3 data-[state=open]:bg-surface-3">
        {menu.icon}
        <span className="min-w-0 flex-1 truncate">{menu.label}</span>
        {menu.hint && <span className="text-small text-subtle">{menu.hint}</span>}
        <ChevronRight className="h-3.5 w-3.5 text-muted" />
      </M.SubTrigger>
      <M.Portal>
        <M.SubContent sideOffset={6} className={cn(MENU_CONTENT_CLASS, "max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto")}>
          {menu.items.map((it, i) => (
            <MenuEntry key={i} item={it} />
          ))}
        </M.SubContent>
      </M.Portal>
    </M.Sub>
  );
}

export function DropdownMenu({ trigger, items, align = "end", header, onOpen }: { trigger: ReactNode; items: Array<MenuItem | SubMenu | MenuHeading>; align?: "start" | "end"; header?: ReactNode; onOpen?: () => void }) {
  return (
    <M.Root onOpenChange={(open) => open && onOpen?.()}>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content align={align} sideOffset={4} className={cn(MENU_CONTENT_CLASS, "max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto")}>
          {header && <div className="px-2.5 py-1.5 text-small text-subtle">{header}</div>}
          {items.map((it, i) =>
            "heading" in it ? (
              <div key={i} role="presentation" className={cn("px-2.5 pb-1 text-caption text-subtle", i ? "mt-1 rule-t pt-2" : "pt-1.5")}>
                {it.heading}
              </div>
            ) : "items" in it ? (
              <SubMenuEntry key={i} menu={it} />
            ) : (
              <MenuEntry key={i} item={it} />
            ),
          )}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}
