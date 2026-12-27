import { ArchiveRestore, Bell, ChartNoAxesColumn, Cloud, FileText, Info, MessagesSquare, Palette, RefreshCw, ShieldBan, SlidersHorizontal, Stethoscope, Waypoints } from "lucide-react";
import type { Settings } from "@forge/protocol";
import { SETTINGS_SECTIONS, type SettingsSection } from "@/stores/ui";
import type { SettingsSectionDef } from "./layout";
import { t } from "@/i18n";

/** What every page of the settings gets; save is false when it failed (the error was shown then). */
export interface PageProps {
  s: Settings;
  save: (patch: Partial<Settings>) => Promise<boolean>;
}

const ICONS: Record<SettingsSection, SettingsSectionDef<SettingsSection>["Icon"]> = {
  general: SlidersHorizontal,
  design: Palette,
  notifications: Bell,
  providers: Waypoints,
  sessions: MessagesSquare,
  usage: ChartNoAxesColumn,
  rules: FileText,
  policy: ShieldBan,
  backup: ArchiveRestore,
  github: Cloud,
  updates: RefreshCw,
  diagnostics: Stethoscope,
  about: Info,
};

/** The menu of the settings, in its order: how FORGE looks and behaves, the AI, protection and accounts, FORGE itself. */
export const SETTINGS_GROUPS: ReadonlyArray<{ id: keyof typeof t.views.settings.groups; sections: readonly SettingsSection[] }> = [
  { id: "app", sections: ["general", "design", "notifications"] },
  { id: "ai", sections: ["providers", "sessions", "usage", "rules"] },
  { id: "safety", sections: ["policy", "backup", "github"] },
  { id: "forge", sections: ["updates", "diagnostics", "about"] },
];

export const SECTIONS: ReadonlyArray<SettingsSectionDef<SettingsSection>> = SETTINGS_SECTIONS.map((id) => ({ id, Icon: ICONS[id], ...t.views.settings.sections[id] }));
