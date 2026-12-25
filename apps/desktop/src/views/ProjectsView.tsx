import { useCallback, useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Eye, FolderInput, FolderMinus, FolderPlus, Folders, ListPlus, MoreHorizontal, Pencil, Search, X } from "lucide-react";
import type { ProjectWithStatus } from "@forge/protocol";
import { call, keys, useProjects } from "@/lib/queries";
import { contextItems } from "@/lib/context-menu";
import { glide } from "@/lib/page-morph";
import { cn, relativeTime } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import { useProjectGroupDialogs } from "@/stores/project-groups";
import { Page } from "@/components/layout/Page";
import { Button } from "@/components/ui/button";
import { DropdownMenu, type MenuItem } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import { LoadError } from "@/components/ui/load-error";
import { EmptyState } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { AddProjectActions } from "@/components/projects/AddProjectActions";
import { ProjectCard, useProjectMenu } from "@/components/projects/ProjectCard";
import { ProjectIcon } from "@/components/projects/ProjectIcon";
import { ProjectPixels } from "@/components/projects/ProjectPixels";
import { PixelFire } from "@/components/ui/pixels";
import { RemoveProjectDialog } from "@/components/projects/RemoveProjectDialog";
import { setProjectGroup } from "@/components/projects/ProjectGroupDialogs";
import { MissingFoldersBanner, UntrackedFolders } from "@/components/projects/UntrackedFolders";
import { sortGroupFolders } from "@/components/projects/ProjectFolderDialogs";
import { ProjectDragGhost, dropTargetProps, startProjectDrag, useDropState, useProjectDrag } from "@/components/projects/project-drag";
import { CardGridSkeleton } from "@/components/ui/skeleton";
import { agentBusy, groupKey, groupNames, groupProjects, splitProjects, withEmptyGroups, type ProjectGroupSection } from "@/lib/project-tree";
import { t } from "@/i18n";

type Filter = "all" | "favorites" | "dirty" | "missing";
/** value of the "all groups" entry; group keys are lower-case names and "" */
const ALL_GROUPS = "*";
const GRID = "stagger grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4";

export function ProjectsView() {
  const projects = useProjects();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [removing, setRemoving] = useState<ProjectWithStatus | null>(null);
  const groupFilter = useUi((s) => s.projectGroupFilter);
  const showProjectGroup = useUi((s) => s.showProjectGroup);
  const emptyGroups = useProjectGroupDialogs((s) => s.emptyGroups);
  const openCreate = useProjectGroupDialogs((s) => s.openCreate);
  const draggingGrouped = useProjectDrag((s) => !!s.project?.group);
  const qc = useQueryClient();
  const groupFolders = useQuery({ queryKey: keys.groupFolders, queryFn: () => call("projects.groupFolders", {}), staleTime: 60_000 });
  // The folders on disk are read again when the project list changes (structural sharing keeps the
  // reference while nothing changed), not on every refetch.
  useEffect(() => {
    if (projects.data) void qc.invalidateQueries({ queryKey: keys.untracked });
  }, [projects.data, qc]);

  // Agents (worktrees) are shown inside the card of their project, not as projects of their own.
  const { roots, agentsOf } = useMemo(() => splitProjects(projects.data ?? []), [projects.data]);
  const groups = useMemo(() => groupNames(roots), [roots]);
  // Groups without a project yet (made a moment ago, or a group folder FORGE made) stand as empty sections to drag projects into.
  const pending = useMemo(() => {
    const out: string[] = [];
    for (const g of [...emptyGroups, ...(groupFolders.data?.groups ?? [])]) {
      if (!groups.some((x) => groupKey(x) === groupKey(g)) && !out.some((x) => groupKey(x) === groupKey(g))) out.push(g);
    }
    return out;
  }, [emptyGroups, groupFolders.data, groups]);
  const grouped = groups.length > 0 || pending.length > 0;
  // A filter for a group that no longer exists (renamed elsewhere, on the phone) shows all again.
  const activeGroup = grouped && groupFilter !== null && (groupFilter === "" || groups.some((g) => groupKey(g) === groupFilter)) ? groupFilter : null;
  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const matches = (p: ProjectWithStatus) => `${p.name} ${p.path} ${p.group ?? ""} ${p.git?.branch ?? ""} ${p.tags.join(" ")} ${p.technologies.join(" ")}`.toLowerCase().includes(needle);
    return roots.filter((p) => {
      const agents = agentsOf.get(p.id) ?? [];
      if (activeGroup !== null && groupKey(p.group) !== activeGroup) return false;
      if (needle && !matches(p) && !agents.some(matches)) return false;
      if (filter === "favorites") return p.favorite;
      if (filter === "dirty") return [p, ...agents].some((x) => (x.git?.changedCount ?? 0) > 0);
      if (filter === "missing") return !p.exists;
      return true;
    });
  }, [roots, agentsOf, q, filter, activeGroup]);
  // Counted from the grouped agents: the folder of the temporary chats is neither a root nor an agent.
  const agentCount = useMemo(() => [...agentsOf.values()].reduce((n, agents) => n + agents.length, 0), [agentsOf]);
  const filtering = q.trim() !== "" || filter !== "all";
  const sections = useMemo(() => {
    const list = groupProjects(items);
    // Empty groups would only be noise next to search hits or under another group's filter.
    const all = filtering || activeGroup !== null ? list : withEmptyGroups(list, pending);
    // While a grouped project is dragged, "Ohne Gruppe" must be there to drop it on, even when empty.
    return draggingGrouped && !all.some((x) => x.name === null) ? [...all, { key: "", name: null, projects: [] }] : all;
  }, [items, pending, filtering, activeGroup, draggingGrouped]);

  // A worktree belongs to its project's group: dropping one moves the project.
  const moveToGroup = useCallback(
    (p: ProjectWithStatus, group: string | null) => {
      const owner = (p.parentId && projects.data?.find((x) => x.id === p.parentId)) || p;
      void setProjectGroup(qc, owner, group);
    },
    [qc, projects.data],
  );
  const card = (p: ProjectWithStatus) => <ProjectCard key={p.id} p={p} agents={agentsOf.get(p.id)} onRemove={setRemoving} onGroupDrop={grouped ? moveToGroup : undefined} />;

  return (
    <Page
      title={t.views.projects.title}
      room="dock"
      subtitle={t.views.projects.subtitle(roots.length, agentCount)}
      actions={
        <>
          <Button onClick={() => openCreate()}>
            <Folders className="h-3.5 w-3.5" /> {t.projects.groups.create}
          </Button>
          <AddProjectActions />
        </>
      }
    >
      <div className="mb-4 flex gap-2">
        <div className="relative max-w-xl flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-subtle" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.views.projects.searchPlaceholder} className="pl-8" aria-label={t.views.projects.searchLabel} />
        </div>
        {grouped && (
          <Select<string>
            value={activeGroup ?? ALL_GROUPS}
            onChange={(v) => showProjectGroup(v === ALL_GROUPS ? null : v)}
            className="w-44"
            aria-label={t.projects.groups.filterLabel}
            options={[
              { value: ALL_GROUPS, label: t.projects.groups.filterAll },
              ...groups.map((g) => ({ value: groupKey(g), label: g })),
              { value: "", label: t.projects.groups.none },
            ]}
          />
        )}
        <Select<Filter>
          value={filter}
          onChange={setFilter}
          className="w-44"
          aria-label={t.views.projects.filterLabel}
          options={[
            { value: "all", label: t.views.projects.filterAll },
            { value: "favorites", label: t.views.projects.filterFavorites },
            { value: "dirty", label: t.views.projects.filterDirty },
            { value: "missing", label: t.views.projects.filterMissing },
          ]}
        />
      </div>
      {projects.isSuccess && filter !== "missing" && <MissingFoldersBanner roots={roots} onShow={() => setFilter("missing")} />}
      {projects.isLoading && <CardGridSkeleton count={6} min={300} gap="gap-4" body={1} band label={t.views.projects.loading} />}
      {projects.isError && <LoadError query={projects} title={t.views.common.projectsLoadFailed} />}
      {projects.isSuccess && items.length === 0 && (
        <EmptyState title={projects.data.length ? t.views.projects.noMatches : t.views.common.noProjectsYet}>
          {projects.data.length ? t.views.projects.adjustSearch : t.views.projects.addAbove}
        </EmptyState>
      )}
      {grouped ? (
        // A closed group is a tile among the others, an open one takes the whole width; dense fills the gap before it.
        <div data-groups className={cn(GRID, "grid-flow-dense")}>
          {sections.map((s) => (
            // While searching or filtering, closed groups open: a hit must not hide behind a header.
            <GroupSection key={s.key} section={s} forceOpen={filtering} filtered={activeGroup !== null} onRemove={setRemoving} onGroupDrop={moveToGroup}>
              {s.projects.length > 0 ? <div className={GRID}>{s.projects.map(card)}</div> : <EmptyGroup section={s} />}
            </GroupSection>
          ))}
        </div>
      ) : (
        <div data-groups className={GRID}>
          {items.map(card)}
          {projects.isSuccess && items.length > 0 && !filtering && <AddTile />}
        </div>
      )}
      {projects.isSuccess && <UntrackedFolders hide={filtering || activeGroup !== null} />}
      <RemoveProjectDialog project={removing} onClose={() => setRemoving(null)} />
      <ProjectDragGhost />
    </Page>
  );
}

/** The last place of the grid: one more project. */
function AddTile() {
  const setNewProject = useUi((s) => s.setNewProject);
  return (
    <button type="button" onClick={() => setNewProject("import")} className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border text-body text-subtle transition-colors duration-120 hover:border-border-strong hover:bg-surface hover:text-fg">
      <FolderPlus className="h-5 w-5" />
      {t.layout.sidebar.addProject}
    </button>
  );
}

/** An empty group goes from the page, and its folder from disk when empty. */
async function removeEmptyGroup(qc: ReturnType<typeof useQueryClient>, name: string) {
  useProjectGroupDialogs.getState().removeEmptyGroup(name);
  await call("projects.removeEmptyGroup", { group: name }).catch(() => null);
  void qc.invalidateQueries({ queryKey: keys.groupFolders });
  void qc.invalidateQueries({ queryKey: keys.untracked });
}

function GroupSection({ section, forceOpen, filtered, onRemove, onGroupDrop, children }: { section: ProjectGroupSection; forceOpen: boolean; filtered: boolean; onRemove: (p: ProjectWithStatus) => void; onGroupDrop: (p: ProjectWithStatus, group: string | null) => void; children: ReactNode }) {
  const collapsed = useUi((s) => s.collapsedProjectGroups.includes(section.key));
  const toggle = useUi((s) => s.toggleProjectGroup);
  const showProjectGroup = useUi((s) => s.showProjectGroup);
  const dialogs = useProjectGroupDialogs();
  const qc = useQueryClient();
  const drop = useDropState(section.key);
  // An empty group exists only on this screen (or appears while dragging): nothing to fold, rename or filter.
  const empty = section.projects.length === 0;
  const open = forceOpen || empty || !collapsed;
  const label = section.name ?? t.projects.groups.none;
  const m = t.projects.groups;
  const addProjects = { label: m.addProjects, icon: <ListPlus className="h-3.5 w-3.5" />, onSelect: () => dialogs.openCreate(section.name) };

  const items = (): MenuItem[] =>
    empty
      ? section.name
        ? [addProjects, { label: m.removeEmpty, icon: <X className="h-3.5 w-3.5" />, onSelect: () => void removeEmptyGroup(qc, section.name!) }]
        : []
      : [
          { label: open ? m.collapse : m.expand, icon: <ChevronRight className={cn("h-3.5 w-3.5", open && "rotate-90")} />, onSelect: () => toggle(section.key, open) },
          filtered
            ? { label: m.showAll, icon: <Eye className="h-3.5 w-3.5" />, onSelect: () => showProjectGroup(null) }
            : { label: m.showOnly, icon: <Eye className="h-3.5 w-3.5" />, onSelect: () => showProjectGroup(section.key) },
          ...(section.name
            ? [
                addProjects,
                { label: t.projects.folders.sort, icon: <FolderInput className="h-3.5 w-3.5" />, onSelect: () => void sortGroupFolders(qc, section.name) },
                { label: t.projects.folders.sortAll, icon: <FolderInput className="h-3.5 w-3.5" />, onSelect: () => void sortGroupFolders(qc, null) },
                { label: m.rename, icon: <Pencil className="h-3.5 w-3.5" />, onSelect: () => dialogs.openRename(section.name!) },
                { label: m.dissolve, icon: <FolderMinus className="h-3.5 w-3.5" />, danger: true, onSelect: () => dialogs.openDissolve(section.name!) },
              ]
            : []),
        ];

  // The button moves from the tile to the head of the open group and back; the keyboard stays on it.
  const switchTo = (e: MouseEvent<HTMLElement>) => {
    if (e.detail === 0) refocus = section.key;
    // Its projects move from their lines into cards and back, the other groups make room.
    glide(e.currentTarget.closest<HTMLElement>("[data-groups]"), () => toggle(section.key, open));
  };
  const head = (el: HTMLButtonElement | null) => {
    if (!el || refocus !== section.key) return;
    refocus = null;
    el.focus();
  };
  const menu = items().length > 0 && (
    <DropdownMenu
      trigger={
        <Button size="icon-sm" variant="ghost" className="h-6 w-6 shrink-0 rounded text-subtle" aria-label={m.actions}>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      }
      items={items()}
    />
  );
  const dropLook = cn(drop === "target" && "outline-dashed outline-1 outline-border-strong", drop === "over" && "bg-accent-soft outline outline-2 outline-accent");

  if (!open) {
    const shown = section.projects.length > TILE_ROWS + 1 ? section.projects.slice(0, TILE_ROWS) : section.projects;
    const rest = section.projects.length - shown.length;
    return (
      <section
        aria-label={label}
        data-glide={`group ${section.key}`}
        {...dropTargetProps(section.key, section.name)}
        onContextMenu={contextItems(items)}
        className={cn("group flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface outline-offset-2 transition-colors duration-120 hover:border-border-strong", dropLook)}
      >
        {/* The pictures of its projects side by side. */}
        <div aria-hidden className="flex h-14 shrink-0 gap-1 opacity-60 transition-opacity duration-200 group-hover:opacity-100">
          {section.projects.slice(0, 4).map((p) => (
            <ProjectPixels key={p.id} id={p.id} className="h-full min-w-0 flex-1" />
          ))}
        </div>
        <div className="flex items-center gap-1 pl-4 pr-2.5 pt-2">
          <button ref={head} type="button" onClick={switchTo} aria-expanded={false} title={m.toggle(label, false)} className="group/head flex min-w-0 flex-1 items-center gap-2 rounded-md py-1 text-left">
            <span className={cn("truncate text-ui font-semibold", !section.name && "text-muted")}>{label}</span>
            <span className="shrink-0 text-small tabular-nums text-subtle">{section.projects.length}</span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-subtle transition-transform duration-120 group-hover/head:translate-x-0.5" />
          </button>
          {menu}
        </div>
        <div className="flex flex-col px-2 pb-2 pt-1">
          {shown.map((p) => (
            <GroupRow key={p.id} p={p} onRemove={onRemove} onGroupDrop={onGroupDrop} />
          ))}
          {rest > 0 && (
            <button type="button" onClick={switchTo} className="h-8 rounded-md px-2 text-left text-small text-subtle transition-colors duration-120 hover:text-fg">
              {m.more(rest)}
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section aria-label={label} data-glide={`group ${section.key}`} {...dropTargetProps(section.key, section.name)} className={cn("col-span-full rounded-xl py-1 outline-offset-4 transition-[outline-color,background-color] duration-120", dropLook)}>
      <div className="mb-2 flex h-8 items-center gap-1" onContextMenu={contextItems(items)}>
        <button
          ref={head}
          type="button"
          onClick={switchTo}
          disabled={empty}
          aria-expanded
          title={m.toggle(label, true)}
          className="flex min-w-0 items-center gap-2 rounded-md px-1 py-0.5 text-left"
        >
          <span className={cn("truncate text-ui font-semibold", !section.name && "text-muted")}>{label}</span>
          <span className="shrink-0 text-small tabular-nums text-subtle">{section.projects.length}</span>
          {!empty && <ChevronRight className="h-3.5 w-3.5 shrink-0 rotate-90 text-subtle" />}
        </button>
        {menu}
      </div>
      {children}
    </section>
  );
}

/** Projects a closed group names; one more is shown instead of "1 more". */
const TILE_ROWS = 3;
/** Group whose head takes the focus when it appears in its other shape. */
let refocus: string | null = null;

/** A project in a closed group: one click opens it, without opening the group first. */
function GroupRow({ p, onRemove, onGroupDrop }: { p: ProjectWithStatus; onRemove: (p: ProjectWithStatus) => void; onGroupDrop: (p: ProjectWithStatus, group: string | null) => void }) {
  const openProject = useUi((s) => s.openProject);
  const menu = useProjectMenu(p, onRemove);
  const busy = agentBusy(p);
  return (
    <button
      type="button"
      data-tile={p.id}
      data-thing={`project:${p.id}`}
      data-glide={p.id}
      onClick={() => openProject(p.id, null)}
      onPointerDown={(e) => startProjectDrag(e, p, onGroupDrop)}
      onContextMenu={contextItems(menu)}
      title={`${p.name}\n${p.path}`}
      aria-label={t.projects.card.openNamed(p.name)}
      className={cn("flex h-9 min-w-0 items-center gap-2.5 rounded-md px-2 text-left text-body transition-colors duration-120 hover:bg-surface-3", !p.exists && "opacity-60")}
    >
      <span data-tile-icon className="flex shrink-0">
        <ProjectIcon id={p.id} name={p.name} size={22} />
      </span>
      <span className="flex min-w-0 flex-1">
        <span data-tile-name className="truncate">
          {p.name}
        </span>
      </span>
      {busy ? <PixelFire /> : <span className={cn("shrink-0 text-caption tabular-nums", p.exists ? "text-subtle" : "text-danger")}>{!p.exists ? t.projects.card.folderMissing : p.lastSession ? relativeTime(p.lastSession.updatedAt) : ""}</span>}
    </button>
  );
}

/** The body of a group without projects: a place to drop them, or to pick them in a dialog. */
function EmptyGroup({ section }: { section: ProjectGroupSection }) {
  const openCreate = useProjectGroupDialogs((s) => s.openCreate);
  const m = t.projects.groups;
  return (
    <div className="flex h-24 items-center justify-center gap-3 rounded-xl border border-dashed border-border text-caption text-subtle">
      <FolderPlus className="h-4 w-4" />
      <span>{m.emptyHint}</span>
      {section.name && (
        <Button size="sm" variant="ghost" onClick={() => openCreate(section.name)}>
          <ListPlus className="h-3.5 w-3.5" /> {m.addProjects}
        </Button>
      )}
    </div>
  );
}
