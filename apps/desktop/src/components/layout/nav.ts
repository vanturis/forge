import { Blocks, CalendarDays, FolderKanban, History, Home, Settings, type LucideIcon } from "lucide-react";
import { useUi, type View } from "@/stores/ui";
import { t } from "@/i18n";

/** Settings and extensions lie over the view instead of replacing it. */
export type NavTarget = View | "settings" | "extensions";

/** Main views, shared by the sidebar and the command palette. */
export const NAV: ReadonlyArray<{ view: NavTarget; label: string; Icon: LucideIcon }> = [
  { view: "home", label: t.layout.nav.home, Icon: Home },
  { view: "projects", label: t.layout.nav.projects, Icon: FolderKanban },
  { view: "sessions", label: t.layout.nav.sessions, Icon: History },
  { view: "report", label: t.layout.nav.report, Icon: CalendarDays },
  { view: "extensions", label: t.layout.nav.extensions, Icon: Blocks },
  { view: "settings", label: t.layout.nav.settings, Icon: Settings },
];

/** The entry of the sidebar under a point. Asked by place: under a modal window the page itself takes no pointer. */
export function navTargetAt(x: number, y: number): NavTarget | null {
  for (const el of document.querySelectorAll<HTMLElement>("[data-nav]")) {
    const r = el.getBoundingClientRect();
    if (x >= r.left && x < r.right && y >= r.top && y < r.bottom) return el.dataset.nav as NavTarget;
  }
  return null;
}

export function goTo(target: NavTarget) {
  const ui = useUi.getState();
  if (target === "settings") ui.openSettings(ui.settingsSection);
  else if (target === "extensions") ui.openExtensions(ui.extensionsTab);
  else ui.setView(target);
}
