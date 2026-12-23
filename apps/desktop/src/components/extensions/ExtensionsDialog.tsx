import { Settings2 } from "lucide-react";
import { AGENT_IDS, AGENT_NAMES, providerOf, type AgentId } from "@forge/protocol";
import { MenuDialog, type MenuGroup } from "@/components/settings/MenuDialog";
import { ProviderTile } from "@/components/providers/ProviderLogo";
import { Button } from "@/components/ui/button";
import { AgentMark } from "@/lib/agents";
import { useProject, useProviders } from "@/lib/queries";
import { useUi, type ExtensionsTab, type SkillsTab } from "@/stores/ui";
import { DocsTab } from "./DocsTab";
import { HooksTab } from "./HooksTab";
import { McpTab } from "./McpTab";
import { EXTENSION_TAB_DEFS, SKILLS_TAB_DEFS, skillsTabLabel } from "./sections";
import { SkillMarketplace } from "./SkillMarketplace";
import { t } from "@/i18n";

type Tab = Exclude<ExtensionsTab, "skills"> | SkillsTab;
type Page = `${AgentId}/${Tab}`;

const tabDef = (id: "mcp" | "hooks") => EXTENSION_TAB_DEFS.find((d) => d.value === id)!;
const isSkillsTab = (id: Tab): id is SkillsTab => SKILLS_TAB_DEFS.some((d) => d.value === id);
const labelOf = (tab: Tab, agent: AgentId) => (isSkillsTab(tab) ? skillsTabLabel(tab, agent) : tabDef(tab).label);

/** Extensions of Claude Code and of the other providers, each with a submenu of its own: servers, hooks, plugins and skills, for the user and the open project. */
export default function ExtensionsDialog() {
  const open = useUi((s) => s.extensionsOpen);
  const close = useUi((s) => s.closeExtensions);
  const tab = useUi((s) => s.extensionsTab);
  const skillsTab = useUi((s) => s.skillsTab);
  const agent = useUi((s) => s.extensionsAgent);
  const openExtensions = useUi((s) => s.openExtensions);
  const projectId = useUi((s) => s.activeProjectId) ?? undefined;
  const project = useProject(projectId ?? null);
  const current: Tab = tab === "skills" ? skillsTab : tab;
  const show = (a: AgentId, id: Tab) => (isSkillsTab(id) ? openExtensions("skills", id, a) : openExtensions(id, undefined, a));

  const groups = AGENT_IDS.map(
    (a): MenuGroup<Page> => ({
      label: AGENT_NAMES[a],
      submenu: { icon: <AgentMark agent={a} size={18} />, open: a === agent, onOpen: () => show(a, current) },
      sections: (["mcp", "hooks", "marketplace", "own"] as const).map((id) => ({ id: `${a}/${id}` as const, label: labelOf(id, a), Icon: isSkillsTab(id) ? SKILLS_TAB_DEFS.find((d) => d.value === id)!.Icon : tabDef(id).Icon })),
    }),
  );
  return (
    <MenuDialog<Page>
      open={open}
      onClose={close}
      title={t.views.extensions.title}
      menuLabel={t.views.extensions.title}
      groups={groups}
      current={`${agent}/${current}`}
      onSelect={(id) => {
        const [a, page] = id.split("/") as [AgentId, Tab];
        show(a, page);
      }}
      heading={`${AGENT_NAMES[agent]}: ${labelOf(current, agent)}`}
      hint={project.data ? t.views.extensions.subtitleProject(project.data.name) : t.views.extensions.subtitleGlobal}
    >
      <Installed agent={agent}>
        {current === "mcp" && <McpTab agent={agent} projectId={projectId} />}
        {current === "marketplace" && <SkillMarketplace agent={agent} />}
        {current === "own" && <DocsTab kind="skill" agent={agent} projectId={projectId} />}
        {current === "hooks" && <HooksTab agent={agent} projectId={projectId} />}
      </Installed>
    </MenuDialog>
  );
}

/** Without its program a provider has nothing to set up here; the way to it is one click. */
function Installed({ agent, children }: { agent: AgentId; children: React.ReactNode }) {
  const id = providerOf(agent);
  const state = useProviders().data?.find((p) => p.id === id);
  if (!id || !state || state.path) return children;
  const m = t.extensions.provider;
  return (
    <section className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-center shadow-sm">
      <ProviderTile id={id} size="md" />
      <div className="text-ui font-semibold">{m.notInstalled(AGENT_NAMES[id])}</div>
      <p className="max-w-100 text-body text-muted">{m.notInstalledHint}</p>
      <Button variant="primary" onClick={() => useUi.getState().openSettings("providers")}>
        <Settings2 className="h-3.5 w-3.5" /> {m.setUp}
      </Button>
    </section>
  );
}
