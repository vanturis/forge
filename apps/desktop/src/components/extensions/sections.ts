import { Blocks, PackageSearch, PenLine, Server, Webhook, type LucideIcon } from "lucide-react";
import { AGENT_FEATURES, type AgentId } from "@forge/protocol";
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

/** Some programs have plugins but no marketplace to look through. */
export const skillsTabLabel = (id: SkillsTab, agent: AgentId) => (id === "marketplace" && AGENT_FEATURES[agent].plugins === "source" ? t.views.extensions.tabPlugins : SKILLS_TAB_DEFS.find((d) => d.value === id)!.label);

/** What people call the providers, for the search. */
export const AGENT_KEYWORDS: Record<AgentId, string> = { claude: "claude code anthropic", codex: "codex chatgpt openai gpt", antigravity: "antigravity gemini google agy" };

/** Query keys of the extensions; the first word is what a change reported by the sidecar refreshes. */
export const extensionKeys = {
  mcp: (agent: AgentId, projectId: string | undefined) => ["mcp", agent, projectId ?? "global"] as const,
  docs: (kind: string, agent: AgentId, projectId: string | undefined) => ["docs", kind, agent, projectId ?? "global"] as const,
  plugins: (agent: AgentId) => ["plugins", agent] as const,
  marketplaces: (agent: AgentId) => ["pluginMarketplaces", agent] as const,
};
