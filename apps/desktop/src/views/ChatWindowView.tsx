import { useEffect } from "react";
import { useProject, useSession } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { reportChatWindow, type ChatWindowTarget } from "@/lib/chat-windows";
import { loadChatWindowPin } from "@/lib/window-options";
import { hasTitleBar } from "@/lib/title-bar";
import { cn } from "@/lib/utils";
import { splitActive, useUi } from "@/stores/ui";
import { ErrorBoundary } from "@/components/layout/ErrorBoundary";
import { Toaster } from "@/components/layout/Toaster";
import { ContextMenuHost } from "@/components/layout/ContextMenuHost";
import { ImageDialogHost } from "@/components/providers/ImageDialog";
import { TemplateHost } from "@/components/templates/TemplateHost";
import { SessionUsageDialogHost } from "@/components/usage/SessionUsage";
import { TitleTooltips } from "@/components/ui/title-tooltips";
import { EmptyState, ErrorBanner } from "@/components/ui/misc";
import { ChatPanel, ChatPanelSkeleton } from "@/components/workspace/ChatPanel";
import { useLanguageSync } from "@/i18n/sync";
import { useDesignSync } from "@/lib/design";
import { t } from "@/i18n";
import { ClaudeLoginRequiredNotice } from "@/components/settings/ClaudeLoginDialog";

/**
 * A chat window: one session chat of one project, without sidebar, tabs and workspace. The app-wide
 * shortcuts stay with the main window; the composer keeps its own.
 */
export function ChatWindowShell({ target }: { target: ChatWindowTarget }) {
  useLanguageSync();
  useDesignSync();
  useReportShownSession(target.projectId);
  useEffect(() => void loadChatWindowPin(), []);
  const project = useProject(target.projectId);

  let content;
  if (project.isLoading) content = <ChatPanelSkeleton detached />;
  else if (project.isError || !project.data)
    content = (
      <div className="p-6">
        <ErrorBanner title={t.views.chatWindow.projectNotFound}>{errorMessage(project.error)}</ErrorBanner>
      </div>
    );
  else if (!project.data.exists) content = <EmptyState title={t.views.chatWindow.chatUnavailable}>{t.views.chatWindow.folderMissing}</EmptyState>;
  else content = <ChatPanel project={project.data} detached />;

  return (
    <div className={cn("flex h-full min-w-0 flex-col px-2 pb-2", hasTitleBar ? "pt-1.5" : "pt-2")}>
      {/* One floating panel, like the main area of the main window. */}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-shell-main shadow-sm">
        <ErrorBoundary>{content}</ErrorBoundary>
      </main>
      <ImageDialogHost />
      <Toaster />
      <TitleTooltips />
      {/* No command palette in a chat window: the menu leaves out the search. */}
      <ContextMenuHost search={false} />
      <TemplateHost apply={false} />
      <SessionUsageDialogHost />
      <ClaudeLoginRequiredNotice />
    </div>
  );
}

/** Keeps the shell's list of chat windows and the window title in line with the shown session. */
function useReportShownSession(projectId: string) {
  const { sessionId } = splitActive(useUi((s) => s.activeSession[projectId]));
  const session = useSession(sessionId);
  const title = sessionId ? (session.data?.title ?? t.views.common.untitled) : t.views.chatWindow.newSession;
  const ready = !sessionId || !!session.data;
  useEffect(() => {
    if (ready) reportChatWindow(sessionId, title);
  }, [sessionId, title, ready]);
}
