import { MenuDialog, type MenuGroup } from "@/components/settings/MenuDialog";
import { useProject } from "@/lib/queries";
import { useUi, type ExtensionsTab, type SkillsTab } from "@/stores/ui";
import { DocsTab } from "./DocsTab";
import { HooksTab } from "./HooksTab";
import { McpTab } from "./McpTab";
import { EXTENSION_TAB_DEFS, SKILLS_TAB_DEFS } from "./sections";
import { SkillMarketplace } from "./SkillMarketplace";
import { t } from "@/i18n";

type Page = Exclude<ExtensionsTab, "skills"> | SkillsTab;

const def = (id: "mcp" | "hooks") => {
  const { label, Icon } = EXTENSION_TAB_DEFS.find((d) => d.value === id)!;
  return { id, label, Icon };
};
const GROUPS: ReadonlyArray<MenuGroup<Page>> = [
  { label: t.views.extensions.groupConnect, sections: [def("mcp"), def("hooks")] },
  { label: t.views.extensions.tabSkills, sections: SKILLS_TAB_DEFS.map(({ value, label, Icon }) => ({ id: value, label, Icon })) },
];
const isSkillsPage = (id: Page): id is SkillsTab => SKILLS_TAB_DEFS.some((d) => d.value === id);

/** Claude Code extensions: MCP servers, skills and hooks, for the user and the open project. */
export default function ExtensionsDialog() {
  const open = useUi((s) => s.extensionsOpen);
  const close = useUi((s) => s.closeExtensions);
  const tab = useUi((s) => s.extensionsTab);
  const skillsTab = useUi((s) => s.skillsTab);
  const openExtensions = useUi((s) => s.openExtensions);
  const projectId = useUi((s) => s.activeProjectId) ?? undefined;
  const project = useProject(projectId ?? null);
  const current: Page = tab === "skills" ? skillsTab : tab;
  return (
    <MenuDialog
      open={open}
      onClose={close}
      title={t.views.extensions.title}
      menuLabel={t.views.extensions.title}
      groups={GROUPS}
      current={current}
      onSelect={(id) => (isSkillsPage(id) ? openExtensions("skills", id) : openExtensions(id))}
      heading={GROUPS.flatMap((g) => g.sections).find((x) => x.id === current)!.label}
      hint={project.data ? t.views.extensions.subtitleProject(project.data.name) : t.views.extensions.subtitleGlobal}
    >
      {current === "mcp" && <McpTab projectId={projectId} />}
      {current === "marketplace" && <SkillMarketplace />}
      {current === "own" && <DocsTab kind="skill" projectId={projectId} />}
      {current === "hooks" && <HooksTab projectId={projectId} />}
    </MenuDialog>
  );
}
