import { ArchiveRestore, Bell, ChartNoAxesColumn, Cloud, FileStack, FileText, Info, MessagesSquare, Palette, Phone, RefreshCw, ShieldBan, SlidersHorizontal, Stethoscope, Waypoints } from "lucide-react";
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
  templates: FileStack,
  rules: FileText,
  policy: ShieldBan,
  backup: ArchiveRestore,
  github: Cloud,
  phone: Phone,
  updates: RefreshCw,
  diagnostics: Stethoscope,
  about: Info,
};

/** The menu of the settings, in its order: how FORGE looks and behaves, the AI, protection, connections, FORGE itself. */
export const SETTINGS_GROUPS: ReadonlyArray<{ id: keyof typeof t.views.settings.groups; sections: readonly SettingsSection[] }> = [
  { id: "app", sections: ["general", "design", "notifications"] },
  { id: "ai", sections: ["providers", "sessions", "usage", "templates", "rules"] },
  { id: "safety", sections: ["policy", "backup"] },
  { id: "connections", sections: ["github", "phone"] },
  { id: "forge", sections: ["updates", "diagnostics", "about"] },
];

export const SECTIONS: ReadonlyArray<SettingsSectionDef<SettingsSection>> = SETTINGS_SECTIONS.map((id) => ({ id, Icon: ICONS[id], ...t.views.settings.sections[id] }));
