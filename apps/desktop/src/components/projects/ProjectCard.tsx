import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, BookOpen, Bot, CalendarDays, Copy, FolderInput, FolderMinus, FolderSearch, Folders, GitBranch, GitCompareArrows, History, Link, MessageSquarePlus, MoreHorizontal, Settings2, Shield, ShieldAlert, ShieldCheck, ShieldHalf, Star, Tag, Trash2 } from "lucide-react";
import type { ProjectWithStatus } from "@forge/protocol";
import { SessionMark } from "@/lib/agents";
import { call, keys } from "@/lib/queries";
import { contextItems, copyText } from "@/lib/context-menu";
import { revealPath } from "@/components/workspace/file-links";
import { errorMessage } from "@/lib/rpc";
import { relativeTime, cn } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import { toast } from "@/stores/toast";
import { useProjectGroupDialogs } from "@/stores/project-groups";
import { useProjectFolderDialogs } from "@/stores/project-folders";
import { useGitRemoteDialog } from "@/stores/git-remote";
import type { MenuItem } from "@/components/ui/dropdown";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown";
import { PixelFire } from "@/components/ui/pixels";
import { PixelPick } from "@/components/ui/pixel-pick";
import { ProjectIcon, projectTileColor } from "./ProjectIcon";
import { setProjectGroup } from "./ProjectGroupDialogs";
import { switchProjectKnowledge } from "./KnowledgeSwitch";
import { switchProjectAgents } from "./AgentsSwitch";
import { checkRemote } from "@/stores/remote-check";
import { startProjectDrag, useProjectDrag } from "./project-drag";
import { PROFILE_INFO } from "./ProfileBadge";
import { tagLabel } from "@/components/workspace/ProjectSettingsTab";
import { agentBusy, agentLabel } from "@/lib/project-tree";
import { LocalOnlyBadge } from "@/components/settings/SyncLocalOnly";
import { t } from "@/i18n";

/** What can be done with a project: for its card (right click and "…") and its line in a closed group. */
export function useProjectMenu(p: ProjectWithStatus, onRemove: (p: ProjectWithStatus) => void): () => MenuItem[] {
  const openProject = useUi((s) => s.openProject);
  const openProjectSettings = useUi((s) => s.openProjectSettings);
  const openReport = useUi((s) => s.openReport);
  const qc = useQueryClient();

  const toggleFavorite = async () => {
    try {
      await call("projects.update", { projectId: p.id, favorite: !p.favorite });
      await qc.invalidateQueries({ queryKey: keys.projects });
    } catch (e) {
      toast.error(t.projects.card.favoriteNotSaved, errorMessage(e));
    }
  };
  return (): MenuItem[] => [
    // A worktree's folder is FORGE's own; only a main project gets its folder set again.
    ...(!p.exists && !p.parentId ? [{ label: t.projects.folders.relocate, icon: <FolderInput className="h-3.5 w-3.5" />, onSelect: () => useProjectFolderDialogs.getState().openRelocate(p) }] : []),
    { label: t.projects.card.newSession, icon: <MessageSquarePlus className="h-3.5 w-3.5" />, onSelect: () => openProject(p.id, null) },
    ...(p.lastSession ? [{ label: t.projects.card.openLastSession, icon: <History className="h-3.5 w-3.5" />, onSelect: () => openProject(p.id, p.lastSession!.id) }] : []),
    { label: t.projects.card.dailyReport, icon: <CalendarDays className="h-3.5 w-3.5" />, onSelect: () => openReport(p.parentId ?? p.id) },
    ...(p.exists && p.gitEnabled && p.git?.remoteUrl
      ? [
          {
            label: t.git.remoteCheck.checkLabel,
            icon: <GitCompareArrows className="h-3.5 w-3.5" />,
            onSelect: () => {
              openProject(p.id);
              void checkRemote(p.id, true);
            },
          },
        ]
      : []),
    { label: p.favorite ? t.projects.card.removeFavorite : t.projects.card.addFavorite, icon: <Star className="h-3.5 w-3.5" />, onSelect: () => void toggleFavorite() },
    { label: p.group ? t.projects.groups.changeGroup : t.projects.groups.setGroup, icon: <Folders className="h-3.5 w-3.5" />, onSelect: () => useProjectGroupDialogs.getState().openAssign(p) },
    ...(p.group ? [{ label: t.projects.groups.removeFromGroup, icon: <FolderMinus className="h-3.5 w-3.5" />, onSelect: () => void setProjectGroup(qc, p, null) }] : []),
    ...(!p.parentId && p.git?.isRepo ? [{ label: t.git.remote.menu, icon: <Link className="h-3.5 w-3.5" />, onSelect: () => useGitRemoteDialog.getState().open(p) }] : []),
    ...(!p.parentId && p.gitEnabled
      ? [{ label: p.agentsEnabled ? t.projects.agents.menuOff : t.projects.agents.menuOn, icon: <Bot className="h-3.5 w-3.5" />, onSelect: () => switchProjectAgents(qc, p, !p.agentsEnabled) }]
      : []),
    ...(!p.parentId
      ? [{ label: p.knowledgeEnabled ? t.projects.knowledge.menuOff : t.projects.knowledge.menuOn, icon: <BookOpen className="h-3.5 w-3.5" />, onSelect: () => void switchProjectKnowledge(qc, p, !p.knowledgeEnabled) }]
      : []),
    {
      label: t.projects.card.tagsAndAutomation,
      icon: <Tag className="h-3.5 w-3.5" />,
      hint: p.tags.length > 0 ? t.projects.card.tagCount(p.tags.length) : undefined,
      onSelect: () => {
        openProject(p.id);
        openProjectSettings("automation");
      },
    },
    {
      label: t.projects.card.projectSettings,
      icon: <Settings2 className="h-3.5 w-3.5" />,
      onSelect: () => {
        openProject(p.id);
        openProjectSettings("general");
      },
    },
    ...(p.exists ? [{ label: t.projects.card.showInExplorer, icon: <FolderSearch className="h-3.5 w-3.5" />, onSelect: () => void revealPath(p.path) }] : []),
    { label: t.projects.card.copyPath, icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => copyText(p.path) },
    { label: t.projects.card.removeOrDelete, icon: <Trash2 className="h-3.5 w-3.5" />, danger: true, onSelect: () => onRemove(p) },
  ];
}

export function ProjectCard({
  p,
  agents = [],
  onRemove,
  onGroupDrop,
}: {
  p: ProjectWithStatus;
  agents?: ProjectWithStatus[];
  onRemove: (p: ProjectWithStatus) => void;
  /** set: the card can be dragged onto a group section of the projects page */
  onGroupDrop?: (p: ProjectWithStatus, group: string | null) => void;
}) {
  const dragged = useProjectDrag((s) => s.project?.id === p.id);
  const openProject = useUi((s) => s.openProject);
  const menuItems = useProjectMenu(p, onRemove);
  const [hot, setHot] = useState(false);
  const id = p.parentId ?? p.id;
  const facts = [p.path, p.technologies.length > 0 && p.technologies.join(", "), p.tags.length > 0 && `${t.projects.card.activeTags} ${p.tags.map(tagLabel).join(", ")}`].filter(Boolean);

  return (
    <div
      data-tile={p.id}
      data-thing={`project:${p.id}`}
      data-glide={p.id}
      className={cn(
        "group relative flex min-h-27 flex-col overflow-hidden rounded-xl border border-border bg-surface transition-[border-color,opacity] hover:border-border-strong",
        !p.exists && "opacity-70",
        dragged && "border-dashed border-accent opacity-50",
      )}
      onPointerEnter={() => setHot(true)}
      onPointerLeave={() => setHot(false)}
      onPointerDown={onGroupDrop && ((e) => startProjectDrag(e, p, onGroupDrop))}
      onContextMenu={contextItems(menuItems)}
    >
      {/* Calm at rest; under the pointer embers in the project's own colour catch fire at its foot. */}
      {hot && <PixelPick pick={p.id} enter tone={projectTileColor(id).split(" ").at(-1)} className="inset-x-0 bottom-0 h-10 bg-transparent" />}
      <button className="relative flex flex-1 flex-col px-4 pb-3.5 pt-4 text-left" onClick={() => openProject(p.id, null)} aria-label={t.projects.card.openNamed(p.name)} title={`${p.name}\n${facts.join("\n")}`}>
        <span className="flex w-full items-center gap-3 pr-7">
          <span data-tile-icon className="flex shrink-0">
            <ProjectIcon id={id} name={p.name} size={36} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex min-w-0 items-center gap-1.5">
              <span data-tile-name className="truncate text-ui font-semibold">{p.name}</span>
              {p.favorite && <Star className="h-3.5 w-3.5 shrink-0 fill-warning text-warning" aria-label={t.projects.card.favorite} />}
              <LocalOnlyBadge projectId={p.id} />
              {p.profile !== "autonomous" && <ProfileIcon profile={p.profile} />}
            </span>
            <GitLine p={p} />
          </span>
        </span>
        <span className="mt-auto flex w-full min-w-0 items-center gap-3 pt-3.5 text-small">
          {agentBusy(p) && <PixelFire />}
          <span className={cn("min-w-0 flex-1 truncate", p.lastSession ? "text-muted" : "text-subtle")}>{p.lastSession ? (p.lastSession.title ?? t.projects.card.untitled) : t.projects.card.noSession}</span>
          {p.lastSession && <span className="shrink-0 text-caption tabular-nums text-subtle">{relativeTime(p.lastSession.updatedAt)}</span>}
        </span>
      </button>

      {!p.exists && !p.parentId && (
        <div className="relative px-4 pb-3.5">
          <Button size="sm" className="w-full" onClick={() => useProjectFolderDialogs.getState().openRelocate(p)}>
            <FolderInput className="h-3.5 w-3.5" /> {t.projects.folders.relocate}
          </Button>
        </div>
      )}

      {agents.length > 0 && <AgentList agents={agents} />}

      <div className="absolute right-2.5 top-3 opacity-0 transition-opacity duration-120 focus-within:opacity-100 group-hover:opacity-100 has-[[data-state=open]]:opacity-100">
        <DropdownMenu
          trigger={
            <Button size="icon-sm" variant="ghost" className="h-7 w-7 text-subtle" aria-label={t.projects.card.projectActions}>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          }
          items={menuItems()}
        />
      </div>
    </div>
  );
}

/** Branch and state in one line; remote and counts in the tooltip. */
function GitLine({ p }: { p: ProjectWithStatus }) {
  if (!p.exists)
    return (
      <div className="flex items-center gap-1 text-caption text-danger">
        <AlertTriangle className="h-3 w-3" /> {t.projects.card.folderMissing}
      </div>
    );
  if (!p.git) return <div className="text-caption text-subtle">{p.gitEnabled ? t.projects.card.noGitRepo : t.projects.card.gitOff}</div>;
  const g = p.git;
  const state = g.conflicted ? t.projects.card.conflict : g.changedCount > 0 ? t.projects.card.changed(g.changedCount) : null;
  const remote = g.remoteUrl ? (g.remoteUrl.includes("github.com") ? "GitHub" : g.remoteUrl) : t.projects.card.noRemote;
  const changes = g.conflicted ? t.projects.card.mergeConflict : g.changedCount > 0 ? t.projects.card.filesChanged(g.changedCount) : t.projects.card.noOpenChanges;
  return (
    <div
      className="flex min-w-0 items-center gap-1.5 text-caption text-muted"
      title={t.projects.card.gitTitle(g.branch ?? t.projects.card.noBranch, changes, remote, g.ahead || g.behind ? t.projects.card.aheadBehind(g.ahead, g.behind) : "")}
    >
      <GitBranch className="h-3 w-3 shrink-0" />
      <span className="truncate font-mono">{g.branch ?? t.projects.card.noBranch}</span>
      {/* Clean is the normal case and needs no word. */}
      {state && <span className={cn("shrink-0", g.conflicted ? "text-danger" : "text-warning")}>· {state}</span>}
    </div>
  );
}

const PROFILE_ICON = {
  safe: { Icon: ShieldCheck, tone: "text-success" },
  balanced: { Icon: Shield, tone: "text-warning" },
  auto: { Icon: ShieldHalf, tone: "text-warning" },
  autonomous: { Icon: ShieldAlert, tone: "text-danger" },
} as const;

/** The permission profile as a coloured shield; name and meaning in the tooltip. Not shown for the default (autonomous). */
function ProfileIcon({ profile }: { profile: ProjectWithStatus["profile"] }) {
  const { Icon, tone } = PROFILE_ICON[profile];
  return (
    <span className={cn("shrink-0", tone)} title={t.projects.card.profileTitle(PROFILE_INFO[profile].label, PROFILE_INFO[profile].description)}>
      <Icon className="h-3.5 w-3.5" aria-label={t.projects.card.profileLabel(PROFILE_INFO[profile].label)} />
    </span>
  );
}

/** The parallel agents of a project (worktrees), compact inside its card. */
function AgentList({ agents }: { agents: ProjectWithStatus[] }) {
  const openProject = useUi((s) => s.openProject);
  const busy = agents.filter(agentBusy).length;
  return (
    <div className="relative mx-4 mb-4 rounded-lg bg-surface-2">
      <div className="flex items-center gap-1.5 px-2.5 pb-1 pt-2 text-caption text-muted">
        <Bot className="h-3.5 w-3.5" />
        {t.projects.card.agents(agents.length)}
        {busy > 0 && <span className="text-accent">{t.projects.card.working(busy)}</span>}
      </div>
      <ul className="pb-1">
        {agents.slice(0, 5).map((a) => {
          const working = agentBusy(a);
          const waiting = a.lastSession?.status === "waiting_approval";
          return (
            <li key={a.id}>
              <button
                className="flex w-full items-center gap-2 px-2.5 py-1 text-left text-caption hover:bg-surface-3 active:bg-surface-3"
                onClick={() => openProject(a.id)}
                title={`${t.projects.card.openNamed(a.git?.branch ?? a.name)}${a.lastSession ? ` · ${a.lastSession.title ?? t.projects.card.untitled}` : ""}`}
              >
                <span
                  className={cn("h-1.5 w-1.5 shrink-0 rounded-full", waiting ? "bg-warning" : working ? "animate-soft-pulse bg-accent" : (a.git?.changedCount ?? 0) > 0 ? "bg-warning/60" : "bg-success/70")}
                  aria-label={waiting ? t.projects.card.waitingApproval : working ? t.projects.card.agentWorking : t.projects.card.ready}
                />
                <span className="shrink-0 font-mono text-fg">{agentLabel(a)}</span>
                {a.lastSession && <SessionMark agent={a.lastSession.agent} size={12} />}
                <span className="min-w-0 flex-1 truncate text-muted">{a.lastSession?.title ?? t.projects.card.noSessionYet}</span>
                {(a.git?.changedCount ?? 0) > 0 && <span className="shrink-0 tabular-nums text-warning">{a.git!.changedCount}</span>}
                {a.lastSession && <span className="shrink-0 text-subtle">{relativeTime(a.lastSession.updatedAt)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {agents.length > 5 && <div className="px-2.5 pb-2 text-caption text-subtle">{t.projects.card.moreAgents(agents.length - 5)}</div>}
    </div>
  );
}
