import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useShallow } from "zustand/react/shallow";
import { Activity, FolderInput, FolderTree, GitCompare } from "lucide-react";
import { isTmpChat } from "@forge/protocol";
import { call, keys, useProject } from "@/lib/queries";
import { RpcCallError } from "@/lib/rpc";
import { useUi } from "@/stores/ui";
import { useProjectFolderDialogs } from "@/stores/project-folders";
import { LoadError } from "@/components/ui/load-error";
import { Badge, EmptyState, ErrorBanner } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { TabBar } from "@/components/ui/tabs";
import { BarSlotsProvider } from "@/components/workspace/bar-slots";
import { hasTitleBar } from "@/lib/title-bar";
import { useExitPresence } from "@/lib/timing-hooks";
import { cn } from "@/lib/utils";
import { ChatPanel, ChatPanelSkeleton } from "@/components/workspace/ChatPanel";
import { SplitWorkspace } from "@/components/workspace/SplitView";
import { useNarrow, useSplitActive, useWorkspaceTab, WorkspaceHeader } from "@/components/workspace/WorkspaceHeader";
import { GitPanel } from "@/components/git/GitPanel";
import { GitCenter } from "@/components/git/GitCenter";
import { FilesTab } from "@/components/workspace/FilesTab";
import { ProjectSettingsTab } from "@/components/workspace/ProjectSettingsTab";
import { AgentsTab } from "@/components/workspace/AgentsTab";
import { ActivityFeed } from "@/components/workspace/ActivityFeed";
import { FileTree } from "@/components/workspace/FileTree";
import { BottomPanel } from "@/components/workspace/BottomPanel";
import { DevToolsTab } from "@/components/devtools/DevToolsTab";
import { KnowledgeTab } from "@/components/knowledge/KnowledgeTab";
import { ListSkeleton, Skeleton } from "@/components/ui/skeleton";
import { LocalOnlyBanner } from "@/components/settings/SyncLocalOnly";
import { t } from "@/i18n";

const wv = t.views.workspace;

export function WorkspaceView() {
  const active = useUi((s) => s.activeProjectId);
  const leaving = useUi((s) => s.view !== "workspace");
  // A closed project stays on screen until the next view has taken over (page-morph.ts).
  const [last, setLast] = useState(active);
  if (active && active !== last) setLast(active);
  const projectId = active ?? (leaving ? last : null);
  if (!projectId) return <EmptyState title={wv.noProjectOpen}>{wv.noProjectOpenHint}</EmptyState>;
  return (
    <SplitWorkspace projectId={projectId}>
      <MainArea projectId={projectId} />
    </SplitWorkspace>
  );
}

/** The open project with its tabs and panels: the main area of the split view. */
function MainArea({ projectId }: { projectId: string }) {
  const project = useProject(projectId);
  const qc = useQueryClient();

  const missing = project.error instanceof RpcCallError && project.error.code === "NOT_FOUND";
  useEffect(() => {
    // The remembered project was removed meanwhile: fall back to Home.
    if (missing) useUi.getState().closeProject();
  }, [missing]);

  useEffect(() => {
    call("projects.touch", { projectId })
      .then(() => qc.invalidateQueries({ queryKey: keys.projects }))
      .catch(() => {});
  }, [projectId, qc]);

  if (project.isLoading) return <WorkspaceSkeleton />;
  if (project.isError || !project.data)
    return (
      <LoadError query={project} instead className="p-6" />
    );
  return <Workspace projectId={projectId} />;
}

function Workspace({ projectId }: { projectId: string }) {
  const project = useProject(projectId).data!;
  const rightPanelOpen = useUi((s) => s.rightPanelOpen);
  const workspaceTab = useWorkspaceTab(project);
  const narrow = useNarrow();
  // A temporary chat is only the chat: no tab row, side or bottom panel.
  const temp = isTmpChat(project);
  const showRight = rightPanelOpen && !narrow && workspaceTab === "chat" && !temp;
  const right = useExitPresence(showRight, 140);

  return (
    <BarSlotsProvider>
      <div className="flex h-full min-h-0 flex-col">
        <WorkspaceHeader projectId={projectId} />

        {!project.exists && (
          <div className="px-4 pt-1">
            <ErrorBanner
              title={wv.folderMissingTitle}
              action={
                !project.parentId && (
                  <Button size="sm" onClick={() => useProjectFolderDialogs.getState().openRelocate(project)}>
                    <FolderInput className="h-3.5 w-3.5" /> {t.projects.folders.relocate}
                  </Button>
                )
              }
            >
              {wv.folderMissingBody(project.path)}
            </ErrorBanner>
          </div>
        )}
        <LocalOnlyBanner projectId={projectId} />

        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            <div key={workspaceTab} className="min-h-0 flex-1 animate-view-in">
              {workspaceTab === "chat" &&
                (project.exists ? <ChatPanel project={project} /> : <EmptyState title={wv.chatUnavailable}>{t.views.common.folderMissing}</EmptyState>)}
              {workspaceTab === "agents" && <AgentsTab project={project} />}
              {workspaceTab === "git" && <GitCenter project={project} />}
              {workspaceTab === "files" && <FilesTab project={project} />}
              {workspaceTab === "devtools" &&
                (project.exists ? <DevToolsTab project={project} /> : <EmptyState title={wv.devToolsUnavailable}>{t.views.common.folderMissing}</EmptyState>)}
              {workspaceTab === "knowledge" &&
                (project.exists ? <KnowledgeTab project={project} /> : <EmptyState title={wv.knowledgeUnavailable}>{t.views.common.folderMissing}</EmptyState>)}
              {workspaceTab === "settings" && <ProjectSettingsTab project={project} />}
            </div>
            {!temp && <BottomPanel project={project} />}
          </div>
          {right.mounted && <RightPanel projectId={projectId} leaving={right.leaving} />}
        </div>
      </div>
    </BarSlotsProvider>
  );
}

/** Bar, content and side panel at the heights of Workspace, so nothing moves when the project arrives. */
function WorkspaceSkeleton() {
  const { workspaceTab, toolbarOpen, rightPanelOpen } = useUi(useShallow((s) => ({ workspaceTab: s.workspaceTab, toolbarOpen: s.toolbarOpen, rightPanelOpen: s.rightPanelOpen })));
  const narrow = useNarrow();
  const split = useSplitActive();
  const showRight = rightPanelOpen && !narrow && workspaceTab === "chat";
  const tab = (w: number, i: number) => (
    <div key={i} className="flex h-9 items-center gap-2 px-3">
      <Skeleton className="h-4 w-4 rounded-sm" />
      <Skeleton className="hidden h-3 2xl:block" style={{ width: w }} />
    </div>
  );
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-13 shrink-0 items-center gap-2 px-3.5">
        <Skeleton className="ml-1 h-6.5 w-6.5 rounded-md" />
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="ml-3 h-8 w-44 rounded-lg" />
        <Skeleton className="h-3 w-14" />
        {toolbarOpen && <div className="ml-1 flex h-[46px] shrink-0 items-center gap-0.5 overflow-hidden rounded-xl border border-border bg-surface-2/50 px-1">{[32, 56, 24, 48, 56, 44].map(tab)}</div>}
        <div className="flex-1" />
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-7 w-7" />
        <Skeleton className="h-8 w-16" />
        {!split && !hasTitleBar && (
          <>
            <Skeleton className="h-7 w-7" />
            <Skeleton className="h-7 w-7" />
          </>
        )}
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1">{workspaceTab === "chat" ? <ChatPanelSkeleton /> : <ListSkeleton rows={8} className="p-5" />}</div>
        </div>
        {showRight && (
          <div className="my-2.5 mr-2.5 flex w-100 shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-shell-side shadow-sm xl:w-110">
            <div className="mx-2 mt-2 flex h-[42px] shrink-0 items-center rounded-xl border border-border bg-surface-2/50 px-1">{[52, 76, 60].map(tab)}</div>
            <ListSkeleton rows={8} className="px-4" />
          </div>
        )}
      </div>
    </div>
  );
}

type RightTab = "files" | "git" | "activity";

function RightPanel({ projectId, leaving = false }: { projectId: string; leaving?: boolean }) {
  const project = useProject(projectId).data!;
  const [chosen, setTab] = useState<RightTab>("files");
  const tab = chosen === "git" && !project.gitEnabled ? "files" : chosen;
  return (
    <aside className={cn("mb-2.5 mr-2.5 flex w-100 shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-shell-side shadow-sm xl:w-110", leaving ? "pointer-events-none animate-panel-out" : "animate-panel-in")}>
      <div className="flex shrink-0 items-center p-2 pb-0">
        <TabBar<RightTab>
          size="md"
          fit
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "files", label: wv.tabFiles, icon: <FolderTree className="h-4 w-4" /> },
            ...(project.gitEnabled
              ? [{ value: "git" as const, label: wv.tabChanges, icon: <GitCompare className="h-4 w-4" />, badge: project.git?.changedCount ? <Badge tone="warning">{project.git.changedCount}</Badge> : undefined }]
              : []),
            { value: "activity", label: wv.tabActivity, icon: <Activity className="h-4 w-4" /> },
          ]}
        />
      </div>
      <div key={tab} className="min-h-0 flex-1 animate-view-in">
        {tab === "files" ? <FileTree project={project} /> : tab === "git" ? <GitPanel key={project.id} project={project} compact /> : <ActivityFeed projectId={projectId} projectDir={project.path} />}
      </div>
    </aside>
  );
}
