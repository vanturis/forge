import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, FolderOpen, GitBranch, GitMerge, Globe, MoreHorizontal, Plus, RotateCcw, Square, Trash2 } from "lucide-react";
import type { DevServerState, Project, ProjectWithStatus, SessionStatus } from "@forge/protocol";
import { SessionMark } from "@/lib/agents";
import { call, keys, useProjects } from "@/lib/queries";
import { errorMessage, RpcCallError } from "@/lib/rpc";
import { chatWindowsOfProject, closeChatWindows } from "@/lib/chat-windows";
import { closeProjectTerminals } from "@/lib/terminal-registry";
import { cn, relativeTime } from "@/lib/utils";
import { contextItems } from "@/lib/context-menu";
import { openDevServer, prepareWorktree, stopDevServer } from "@/lib/dev-server-actions";
import { useUi } from "@/stores/ui";
import { useAgentReview } from "@/stores/agent-review";
import { toast } from "@/stores/toast";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { LoadError } from "@/components/ui/load-error";
import { DropdownMenu } from "@/components/ui/dropdown";
import { Checkbox, InfoTip, SectionTitle } from "@/components/ui/misc";
import { LimitForecastWarning } from "@/components/usage/UsageWindows";
import { SessionStatusText } from "./SessionStatusBadge";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { t } from "@/i18n";
import { AgentEnvironment } from "./AgentEnvironment";

/**
 * Parallel agents of the open project: each runs in its own git worktree (separate folder and
 * branch), so several Claude sessions can work on one repository at the same time. Inside a
 * worktree the tab shows the agents of its main project.
 */
export function AgentsTab({ project }: { project: ProjectWithStatus }) {
  const projects = useProjects();
  const openProject = useUi((s) => s.openProject);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<ProjectWithStatus | null>(null);
  const [force, setForce] = useState(false);
  const [deleteBranch, setDeleteBranch] = useState(false);
  const qc = useQueryClient();
  const all = projects.data ?? [];
  const rootId = project.parentId ?? project.id;
  const root = project.parentId ? all.find((p) => p.id === rootId) : project;
  const worktrees = all.filter((p) => p.parentId === rootId);
  // A worktree finds its main project only in the project list; until that is there, nothing is missing yet.
  const findingRoot = !!project.parentId && projects.isLoading;
  const blocker = findingRoot
    ? null
    : !root
      ? t.workspace.agents.rootMissing
      : !root.exists
        ? t.workspace.agents.folderMissing
        : !root.git
          ? t.workspace.agents.needsGit
          : !root.agentsEnabled
            ? t.workspace.agents.agentsOff
            : null;
  // The switch lives in the settings of the main project, also when the tab is open in one of its worktrees.
  const openAgentsSetting = () => {
    if (!root) return;
    if (root.id !== project.id) openProject(root.id);
    useUi.getState().openProjectSettings("general");
  };

  const remove = async () => {
    if (!removing) return;
    try {
      closeProjectTerminals([removing.id]);
      const windows = await chatWindowsOfProject(qc, removing.id);
      const r = await call("worktrees.remove", { projectId: removing.id, force, deleteBranch });
      closeChatWindows(windows);
      const ui = useUi.getState();
      if (ui.activeProjectId === removing.id) {
        if (root) ui.openProject(root.id);
        else ui.closeProject();
      }
      await qc.invalidateQueries({ queryKey: keys.projects });
      if (root) void qc.invalidateQueries({ queryKey: keys.branches(root.id) });
      if (r.branchError) toast.error(t.workspace.agents.removedBranchKept, r.branchError);
      else if (r.deletedBranch) toast.success(t.workspace.agents.removedWithBranch, r.deletedBranch);
      else toast.success(t.workspace.agents.removed, t.workspace.agents.branchStays(removing.git?.branch ?? ""));
    } catch (e) {
      // Uncommitted changes: the dialog stays open and switches to the forced variant.
      if (e instanceof RpcCallError && e.code === "CONFLICT" && !force) setForce(true);
      else toast.error(t.workspace.agents.notRemoved, errorMessage(e));
      throw e;
    }
  };

  const none = projects.isSuccess && !worktrees.length;
  const newAgent = (
    <Button size={none ? "md" : "sm"} variant="primary" onClick={() => setCreating(true)} disabled={!!blocker || findingRoot} title={blocker ?? undefined}>
      <Plus className="h-3.5 w-3.5" /> {t.workspace.agents.newAgent}
    </Button>
  );
  // Why no agent can start, with the way to the switch where that is the reason.
  const reason = blocker && (
    <span className="text-small text-warning">
      {blocker}
      {root && !root.agentsEnabled && root.git && (
        <>
          {" "}
          <button className="text-accent underline" onClick={openAgentsSetting}>
            {t.workspace.agents.agentsOffLink}
          </button>
        </>
      )}
    </span>
  );
  /** The long explanation sits behind the "i": the page leads with the agents themselves. */
  const info = <InfoTip>{t.workspace.agents.intro(root?.name ?? null)}</InfoTip>;

  return (
    <div className="h-full overflow-y-auto px-6 pb-6 pt-4">
      <div className="mx-auto flex max-w-6xl flex-col gap-8">
        {none ? (
          <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-border bg-surface px-4 py-3.5">
            <Bot className="h-5 w-5 shrink-0 text-subtle" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <h2 className="flex items-center gap-1.5 text-body font-semibold">
                {t.workspace.agents.emptyTitle} {info}
              </h2>
              {reason ?? <p className="text-small text-muted">{t.workspace.agents.emptyText}</p>}
            </div>
            {newAgent}
          </section>
        ) : (
          <section>
            <SectionTitle
              action={
                <div className="flex items-center gap-2">
                  {project.parentId && root && (
                    <Button size="sm" variant="ghost" onClick={() => openProject(root.id)}>
                      {t.workspace.agents.openRoot}
                    </Button>
                  )}
                  {newAgent}
                </div>
              }
            >
              <span className="inline-flex items-center gap-1.5">
                {t.workspace.agents.title} {info}
              </span>
            </SectionTitle>
            {reason && <p className="mb-3">{reason}</p>}
            {projects.isLoading && <AgentListSkeleton />}
            {projects.isError && <LoadError query={projects} title={t.workspace.agents.notLoaded} />}
            <ul className="stagger flex flex-col gap-2">
              {worktrees.map((w) => {
                const current = w.id === project.id;
                const last = w.lastSession;
                const status = last?.status as SessionStatus | undefined;
                const working = status === "running" || status === "starting" || status === "waiting_approval" || status === "stopping";
                // An agent that came to rest wants a decision; one at work, or without a task yet, is opened.
                const done = w.exists && !!last && !working && status !== "error";
                const startRemove = () => {
                  setForce(w.exists && !!w.git?.changedCount);
                  setDeleteBranch(false);
                  setRemoving(w);
                };
                const finish = () => useAgentReview.getState().request(w.id);
                const menu = () => {
                  const dev = qc.getQueryData<DevServerState>(keys.devServer(w.id));
                  return [
                    { label: t.workspace.agents.open, icon: <FolderOpen className="h-3.5 w-3.5" />, onSelect: () => openProject(w.id), disabled: current },
                    { label: t.workspace.agents.openDev, icon: <Globe className="h-3.5 w-3.5" />, onSelect: () => void openDevServer(qc, w.id), disabled: !w.exists },
                    ...(dev?.status === "running" ? [{ label: t.workspace.agents.stopDev, icon: <Square className="h-3.5 w-3.5" />, onSelect: () => void stopDevServer(qc, w.id) }] : []),
                    { label: t.workspace.agents.retrySetup, icon: <RotateCcw className="h-3.5 w-3.5" />, onSelect: () => void prepareWorktree(qc, w.id), disabled: !w.exists, hint: t.workspace.agents.retrySetupHint },
                    { label: t.workspace.agents.finish, icon: <GitMerge className="h-3.5 w-3.5" />, onSelect: finish, disabled: !w.exists },
                    { label: t.workspace.agents.remove, icon: <Trash2 className="h-3.5 w-3.5" />, onSelect: startRemove, danger: true },
                  ];
                };
                const branch = w.git?.branch ?? w.name;
                return (
                  <li
                    key={w.id}
                    data-thing={`project:${w.id}`}
                    data-agent={w.id}
                    className={cn("flex items-center gap-4 rounded-xl border bg-surface py-3 pl-4 pr-3", status === "waiting_approval" ? "border-warning/40" : "border-border")}
                    onContextMenu={contextItems(menu)}
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex min-w-0 items-center gap-2">
                        {last && <SessionMark agent={last.agent} />}
                        <span className={cn("min-w-0 truncate text-body font-medium", !last && "text-muted")}>{last ? (last.title ?? t.workspace.agents.untitled) : t.workspace.agents.noSession}</span>
                      </div>
                      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-small text-muted">
                        {status && <SessionStatusText status={status} />}
                        <span className="flex min-w-0 items-center gap-1.5" title={w.path}>
                          <GitBranch className="h-3.5 w-3.5 shrink-0 text-subtle" />
                          <span className="truncate font-mono text-caption">{branch}</span>
                        </span>
                        {!w.exists ? (
                          <span className="text-danger">{t.workspace.agents.folderMissingBadge}</span>
                        ) : (
                          !!w.git?.changedCount && <span>{t.workspace.agents.changed(w.git.changedCount)}</span>
                        )}
                        {last && <span className="text-subtle">{relativeTime(last.updatedAt)}</span>}
                        {w.exists && <AgentEnvironment projectId={w.id} />}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {done && !current && (
                        <Button size="sm" variant="ghost" onClick={() => openProject(w.id)}>
                          {t.workspace.agents.open}
                        </Button>
                      )}
                      {done ? (
                        <Button size="sm" variant="outline" onClick={finish} title={t.workspace.agents.finishTitle}>
                          <GitMerge className="h-3.5 w-3.5" /> {t.workspace.agents.finish}
                        </Button>
                      ) : (
                        <Button size="sm" variant={status === "waiting_approval" ? "primary" : "outline"} onClick={() => openProject(w.id)} disabled={current} title={current ? t.workspace.agents.currentlyOpen : undefined}>
                          {current ? t.workspace.agents.opened : t.workspace.agents.open}
                        </Button>
                      )}
                      <DropdownMenu
                        items={menu()}
                        trigger={
                          <Button size="icon-sm" variant="ghost" aria-label={t.workspace.agents.actionsOf(branch)} title={t.workspace.agents.actions}>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        }
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <Subagents projectId={project.id} />
      </div>

      {root && <NewAgentDialog open={creating} onOpenChange={setCreating} root={root} />}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={t.workspace.agents.removeTitle}
        description={[
          force ? t.workspace.agents.removeForce : t.workspace.agents.removePlain,
          deleteBranch ? t.workspace.agents.removeDeleteBranch : t.workspace.agents.removeKeepBranch,
        ].join(" ")}
        confirmLabel={force || deleteBranch ? t.workspace.agents.removeAnyway : t.workspace.agents.remove}
        danger
        shatters={removing && `project:${removing.id}`}
        requireText={force ? t.workspace.agents.confirmWord : undefined}
        onConfirm={remove}
      >
        <div className="space-y-3">
          <Checkbox
            checked={deleteBranch}
            onChange={setDeleteBranch}
            label={removing?.git?.branch ? t.workspace.agents.deleteBranchNamed(removing.git.branch) : t.workspace.agents.deleteBranch}
          />
          <p className="text-small text-muted">{t.workspace.agents.removeNote}</p>
        </div>
      </ConfirmDialog>
    </div>
  );
}

/** The user's own subagents, one line each; without any a single line says where to make them. */
function Subagents({ projectId }: { projectId: string }) {
  const openExtensions = useUi((s) => s.openExtensions);
  const docs = useQuery({ queryKey: ["docs", "agent", projectId], queryFn: () => call("config.docs", { kind: "agent", projectId }) });
  const link = (
    <button className="text-fg underline decoration-border-strong underline-offset-2 hover:decoration-fg" onClick={() => openExtensions(useUi.getState().extensionsTab)}>
      {t.workspace.agents.subagentsLink}
    </button>
  );
  const info = (
    <InfoTip>
      {t.workspace.agents.subagentsIntro} {t.workspace.agents.subagentsLink}.
    </InfoTip>
  );
  if (docs.data?.length === 0)
    return (
      <p className="flex items-center gap-1.5 px-1 text-small text-subtle">
        {t.workspace.agents.noSubagents} {link} {info}
      </p>
    );
  return (
    <section>
      <SectionTitle action={<span className="text-small text-muted">{link}</span>}>
        <span className="inline-flex items-center gap-1.5">
          {t.workspace.agents.subagents} {info}
        </span>
      </SectionTitle>
      {docs.isLoading && <SubagentListSkeleton />}
      {docs.isError && <LoadError query={docs} title={t.workspace.agents.subagentsNotLoaded} />}
      <ul className="flex flex-col">
        {docs.data?.map((a) => (
          <li key={`${a.scope}:${a.name}`} className="flex h-9 items-center gap-2.5 text-body" title={a.description || undefined}>
            <Bot className="h-4 w-4 shrink-0 text-subtle" />
            <span className="max-w-[40%] shrink-0 truncate">{a.name}</span>
            <span className="min-w-0 flex-1 truncate text-small text-muted">{a.description}</span>
            <span className="shrink-0 text-small text-subtle">{a.scope === "user" ? t.workspace.agents.scopeGlobal : t.workspace.agents.scopeProject}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Rows as AgentsTab renders them: task, then status and branch, the action on the right. */
function AgentListSkeleton() {
  return (
    <SkeletonRegion label={t.workspace.agents.loadingWorktrees} className="flex flex-col gap-2">
      {[45, 60].map((w) => (
        <div key={w} className="flex items-center gap-4 rounded-xl border border-border bg-surface py-3 pl-4 pr-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex h-5 items-center">
              <Skeleton className="h-3" style={{ width: `${w}%` }} />
            </div>
            <div className="flex h-5 items-center gap-3">
              <Skeleton className="h-2.5 w-16" />
              <Skeleton className="h-2.5 w-32" />
            </div>
          </div>
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-7 w-7" />
        </div>
      ))}
    </SkeletonRegion>
  );
}

function SubagentListSkeleton() {
  return (
    <SkeletonRegion label={t.workspace.agents.loadingSubagents}>
      {[50, 35].map((w) => (
        <div key={w} className="flex h-9 items-center gap-2.5">
          <Skeleton className="h-4 w-4 shrink-0 rounded-sm" />
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-2.5" style={{ width: `${w}%` }} />
        </div>
      ))}
    </SkeletonRegion>
  );
}

const BRANCH_PREFIX = "agent/";

export function NewAgentDialog({ open, onOpenChange, root }: { open: boolean; onOpenChange: (o: boolean) => void; root: ProjectWithStatus }) {
  const openProject = useUi((s) => s.openProject);
  const qc = useQueryClient();
  const [branch, setBranch] = useState(BRANCH_PREFIX);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const setOpen = (o: boolean) => {
    if (busy) return;
    if (!o) {
      setBranch(BRANCH_PREFIX);
      setPrompt("");
    }
    onOpenChange(o);
  };
  const name = branch.trim();

  const start = async () => {
    setBusy(true);
    let wt: Project;
    try {
      wt = await call("worktrees.create", { projectId: root.id, branch: name });
    } catch (e) {
      toast.error(t.workspace.agents.notStarted, errorMessage(e));
      setBusy(false);
      return;
    }
    void qc.invalidateQueries({ queryKey: keys.projects });
    let sessionId: string | null = null;
    let failure: unknown = null;
    if (prompt.trim()) {
      try {
        sessionId = (await call("sessions.start", { projectId: wt.id, prompt })).id;
      } catch (e) {
        failure = e;
      }
    }
    setBusy(false);
    setBranch(BRANCH_PREFIX);
    setPrompt("");
    onOpenChange(false);
    if (failure) {
      // The worktree exists now; a retry from this dialog would fail on the existing branch.
      const id = wt.id;
      toast.notify({
        tone: "error",
        title: t.workspace.agents.sessionNotStarted,
        body: errorMessage(failure),
        action: { label: t.workspace.agents.openWorktree, onClick: () => openProject(id) },
        duration: 15_000,
      });
      return;
    }
    openProject(wt.id, sessionId);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={t.workspace.agents.newAgent}
      description={t.workspace.agents.newDescription(root.name)}
      footer={
        <>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
            {t.workspace.agents.cancel}
          </Button>
          <Button variant="primary" loading={busy} disabled={!name || name.endsWith("/")} onClick={() => void start()}>
            {t.workspace.agents.start}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label={t.workspace.agents.branch}>
          <Input value={branch} onChange={(e) => setBranch(e.target.value)} className="font-mono text-small" autoFocus />
        </Field>
        <Field label={t.workspace.agents.firstTask}>
          <Textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={4} placeholder={t.workspace.agents.firstTaskPlaceholder} />
        </Field>
        <LimitForecastWarning />
      </div>
    </Dialog>
  );
}
