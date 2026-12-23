import { Blocks, PackageSearch, PenLine, Server, Webhook, type LucideIcon } from "lucide-react";
import type { ExtensionsTab, SkillsTab } from "@/stores/ui";
import { t } from "@/i18n";

/** Pages of the extensions, shared with the command palette. */
export const EXTENSION_TAB_DEFS: ReadonlyArray<{ value: ExtensionsTab; label: string; Icon: LucideIcon }> = [
  { value: "mcp", label: t.views.extensions.tabMcp, Icon: Server },
  { value: "skills", label: t.views.extensions.tabSkills, Icon: Blocks },
  { value: "hooks", label: t.views.extensions.tabHooks, Icon: Webhook },
];

export const SKILLS_TAB_DEFS: ReadonlyArray<{ value: SkillsTab; label: string; Icon: LucideIcon }> = [
  { value: "marketplace", label: t.views.extensions.tabMarketplace, Icon: PackageSearch },
  { value: "own", label: t.views.extensions.tabOwnSkills, Icon: PenLine },
];
