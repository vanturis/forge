import { useState } from "react";
import { Archive, ChevronDown, ChevronRight, FolderOpen, Hourglass, KeyRound, ListTodo, MessageSquarePlus, MoreHorizontal, NotebookText, Pin, PinOff, Plus, Power, ShieldAlert, SquareArrowOutDownLeft, SquareArrowOutUpRight, Trash2 } from "lucide-react";
import { isTmpChat, type ExternalSession, type Project, type Session } from "@forge/protocol";
import { TempChatBadge } from "./TempChat";
import { openChatWindow, reattachChatWindow } from "@/lib/chat-windows";
import { contextItems } from "@/lib/context-menu";
import { setChatWindowPin, useChatWindowPin } from "@/lib/window-options";
import { call, useSessions } from "@/lib/queries";
import { useSessionArchiveDialog } from "@/stores/session-archive";
import { archiveMenuItems } from "./session-archive";
import { errorMessage } from "@/lib/rpc";
import { cn, relativeTime } from "@/lib/utils";
import { EXTERNAL_PREFIX, type SplitPane } from "@/stores/ui";
import { toast } from "@/stores/toast";
import { Button } from "@/components/ui/button";
import { DropdownMenu, type MenuItem } from "@/components/ui/dropdown";
import { Bar, BarNote } from "@/components/ui/bar";
import { InBarSlot, useHasBarSlots } from "./bar-slots";
import { Tooltip } from "@/components/ui/misc";
import { ProjectIcon } from "@/components/projects/ProjectIcon";
import { ChatWindowPinButton } from "@/components/layout/AlwaysOnTopButton";
import { sessionStatusLabel, SessionStatusText } from "./SessionStatusBadge";
import { SummaryButton, SummaryDialog } from "./SummaryButton";
import { CHAT_VIEWS, chatView, ChatViewToggle, setChatView } from "./chat-view";
import { DeleteSessionDialog } from "./DeleteSessionDialog";
import { useSplitLayout } from "./chat-slot";
import { SessionMark } from "@/lib/agents";
import { t } from "@/i18n";

/** The session in the bar: lower than the controls around it and without a box, a step in the path behind the project (owner's wish). */
const SESSION_CHIP =
  "flex h-7 min-w-14 max-w-52 shrink items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 text-small font-medium transition-colors duration-120 hover:bg-surface-3 data-[state=open]:bg-surface-3";

/**
 * The session of a chat in the bar above it: picker and state next to the project, the actions on the
 * right. In a chat window, which has no such bar, it is a bar of its own.
 */
export function SessionBar({
  project,
  session,
  external,
  sessions,
  externals,
  onSelect,
  detached = false,
  inChatWindow = false,
  pane,
  shownElsewhere,
}: {
  project: Project;
  session: Session | null;
  external: ExternalSession | null;
  sessions: Session[];
  externals: ExternalSession[];
  onSelect: (id: string | null) => void;
  /** the bar of a chat window: project and title instead of the session picker */
  detached?: boolean;
  /** the session is shown in a chat window (bar of the main window) */
  inChatWindow?: boolean;
  /** the bar of the chat of a further area of the split view */
  pane?: SplitPane;
  /** sessions another chat of the split view shows; not offered in the picker */
  shownElsewhere?: ReadonlySet<string>;
}) {
  const m = t.workspace.sessionBar;
  const am = t.workspace.archive;
  // Same query as the chat's session list; the archive of the project comes along with it.
  const archivedCount = useSessions(detached ? null : project.id).data?.archived?.length ?? 0;
  const title = session?.title ?? (external ? external.summary : m.newSession);
  // A new session has no mark yet: who will lead it is still being picked in the input bar.
  const shownLead = session ?? external;
  // Captured when the dialog opens: the shown session may change behind it (Strg+Tab, a notification).
  const [deleting, setDeleting] = useState<Session | null>(null);
  const [summary, setSummary] = useState(false);
  const split = useSplitLayout();
  const slotted = useHasBarSlots() && !detached;
  // Several chats side by side: buttons without labels, so the title keeps some room.
  const compact = !!pane || (split?.shown ?? 1) > 1;
  const taken = (id: string) => shownElsewhere?.has(id) ?? false;
  // A chat window offers its own actions on a right click of its bar.
  const windowItems = contextItems(() => {
    const pinned = useChatWindowPin.getState().on;
    return [
      ...(pinned === null
        ? []
        : [
            pinned
              ? { label: m.unpin, icon: <PinOff className="h-3.5 w-3.5" />, onSelect: () => void setChatWindowPin(false) }
              : { label: m.pin, icon: <Pin className="h-3.5 w-3.5" />, onSelect: () => void setChatWindowPin(true) },
          ]),
      { label: m.recallToMain, icon: <SquareArrowOutDownLeft className="h-3.5 w-3.5" />, onSelect: () => void reattachChatWindow() },
    ];
  });
  // The main window's bar offers what its buttons do: archive or bring back, and delete.
  const sessionItems = contextItems(() =>
    session
      ? [...archiveMenuItems(session), { label: m.deleteSession, icon: <Trash2 className="h-3.5 w-3.5" />, danger: true, onSelect: () => setDeleting(session) }]
      : [],
  );
  const canStop = !!session?.live && (session.status === "idle" || session.status === "error");
  const stopProcess = () => session && call("sessions.close", { sessionId: session.id }).catch((e: unknown) => toast.error(m.stopFailed, errorMessage(e)));
  // What the row has no button for: the same entries as the right click, plus window and stop.
  const viewMenu = { all: t.chat.view.menuAll, prompts: t.chat.view.menuPrompts, answers: t.chat.view.menuAnswers, files: t.chat.view.menuFiles };
  const moreItems: MenuItem[] = session
    ? [
        // The views of the chat, for when the bar has no room for their switch.
        ...CHAT_VIEWS.filter((v) => v.id !== chatView(session.id)).map((v) => ({ label: viewMenu[v.id], icon: <v.Icon className="h-3.5 w-3.5" />, onSelect: () => setChatView(session.id, v.id) })),
        ...(!inChatWindow ? [{ label: m.openWindow, icon: <SquareArrowOutUpRight className="h-3.5 w-3.5" />, onSelect: () => void openChatWindow(project.id, session.id, session.title) }] : []),
        ...(canStop ? [{ label: m.stopProcess, icon: <Power className="h-3.5 w-3.5" />, hint: session.background.length ? m.stopHintBackground : m.stopHint, onSelect: () => void stopProcess() }] : []),
        { label: t.chat.summary.label, icon: <NotebookText className="h-3.5 w-3.5" />, onSelect: () => setSummary(true) },
        ...archiveMenuItems(session),
        { label: m.deleteSession, icon: <Trash2 className="h-3.5 w-3.5" />, danger: true, onSelect: () => setDeleting(session) },
      ]
    : [];

  // Next to the project: which session this is and how it is doing.
  const lead = (
    <div className="flex min-w-0 animate-fade-in items-center gap-2.5" onContextMenu={detached ? windowItems : sessionItems}>
      {detached ? (
        // Shrinks before the badges next to it; the title gives way first, then the project name.
        <div className="flex min-w-8 items-center gap-2 overflow-hidden text-body" title={`${project.name} · ${title}`}>
          <ProjectIcon id={project.parentId ?? project.id} name={project.name} size={22} className="shrink-0 rounded-md" />
          <span className="min-w-0 max-w-40 truncate text-muted">{project.name}</span>
          <ChevronRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-subtle" />
          {shownLead && <SessionMark agent={shownLead.agent} />}
          <span className="min-w-0 shrink-[4] truncate font-medium">{title}</span>
        </div>
      ) : (
        <DropdownMenu
          align="start"
          header={sessions.length || externals.length ? m.sessionsHeader : m.noSessions}
          trigger={
            <button
              className={SESSION_CHIP}
              aria-label={m.pickSession}
              title={title}
            >
              {shownLead && <SessionMark agent={shownLead.agent} size={13} />}
              <span className="truncate">{title}</span>
              <ChevronDown className="h-3 w-3 shrink-0 text-subtle" />
            </button>
          }
          items={[
            { label: m.newSession, icon: <MessageSquarePlus className="h-3.5 w-3.5" />, onSelect: () => onSelect(null), hint: pane ? undefined : m.newSessionShortcut },
            ...sessions.slice(0, 30).map((s) => ({
              label: s.title ?? m.untitled,
              hint: taken(s.id) ? m.openBeside : relativeTime(s.updatedAt),
              disabled: taken(s.id),
              icon: (
                <>
                  <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", s.live ? "bg-accent" : "bg-subtle")} />
                  <SessionMark agent={s.agent} />
                </>
              ),
              onSelect: () => onSelect(s.id),
            })),
            ...externals.slice(0, 15).map((e) => ({
              label: e.summary,
              hint: taken(EXTERNAL_PREFIX + e.claudeSessionId) ? m.openBeside : m.terminal,
              disabled: taken(EXTERNAL_PREFIX + e.claudeSessionId),
              icon: <SessionMark agent={e.agent} />,
              onSelect: () => onSelect(EXTERNAL_PREFIX + e.claudeSessionId),
            })),
            // The archive stays folded: one entry with the count, the list opens in its own dialog.
            ...(archivedCount > 0
              ? [{ label: am.entry, hint: am.count(archivedCount), icon: <Archive className="h-3.5 w-3.5 text-muted" />, onSelect: () => useSessionArchiveDialog.getState().open(project.id) }]
              : []),
          ]}
        />
      )}
      {/* State and remarks are never cut off: a narrow bar keeps their dot and icons, the words go into the tooltips. */}
      <div className="flex shrink-0 items-center gap-2.5">
        {session && (
          <span
            title={sessionStatusLabel(session.status, session.live, session.autoContinueAt)}
            className="shrink-0 whitespace-nowrap text-body text-muted [&_[data-status-label]]:hidden @3xl:[&_[data-status-label]]:inline"
          >
            <SessionStatusText status={session.status} live={session.live} autoContinueAt={session.autoContinueAt} />
          </span>
        )}
        {/* Remarks in the look of the state before them (BarNote), not as badges. */}
        {session?.archived && <BarNote icon={<Archive />}>{am.badge}</BarNote>}
        {!!session?.background.length && (
          <Tooltip content={session.background.map((t) => t.description).join(", ")}>
            <span className="flex shrink-0">
              <BarNote tone="accent" icon={<Hourglass className="animate-soft-pulse" />}>
                {m.background(session.background.length)}
              </BarNote>
            </span>
          </Tooltip>
        )}
        {session?.permissionMode === "plan" && (
          <BarNote tone="accent" icon={<ListTodo />}>
            {m.planOnly}
          </BarNote>
        )}
        {/* The profile chip next to it says "Autonom" already; only a session that bypasses against the project's profile is worth a remark. */}
        {session?.permissionMode === "bypassPermissions" && project.profile !== "autonomous" && (
          <BarNote tone="danger" icon={<ShieldAlert />}>
            Bypass
          </BarNote>
        )}
        {session?.apiKeySource && session.apiKeySource !== "none" && (
          <BarNote tone="warning" icon={<KeyRound />} className="max-w-56" title={`Auth: ${session.apiKeySource}`}>
            Auth: {session.apiKeySource}
          </BarNote>
        )}
        {/* A temporary chat works in a folder of its own below the project's: no remark there. */}
        {session && session.cwd !== project.path && !isTmpChat(project) && (
          <BarNote tone="warning" icon={<FolderOpen />} className="max-w-64" title={`cwd: ${session.cwd}`}>
            {session.cwd}
          </BarNote>
        )}
      </div>
    </div>
  );

  // Before the permission profile: what can be done with the session (owner's wish: not between the profile and "Neu").
  const menu = session && (
    <DropdownMenu
      header={title}
      trigger={
        <Button size="icon" variant="ghost" className="shrink-0" aria-label={m.more} title={m.more}>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      }
      items={moreItems}
    />
  );

  // On the right: the view of the chat, and the way to a new session.
  const actions = (
    <div className="flex shrink-0 animate-fade-in items-center gap-1">
      {isTmpChat(project) && <TempChatBadge compact={compact} />}
      {session && (
        // In the bar of an area the switch shows only with room to spare; the menu next to it has the views too.
        <div className={slotted ? "hidden @[96rem]:flex" : "flex"}>
          <ChatViewToggle sessionId={session.id} compact={compact || slotted} />
        </div>
      )}
      {/* Only a chat window shows the summary as a button; in the bar of an area it sits in the menu (owner's wish). */}
      {session && detached && <SummaryButton sessionId={session.id} title={session.title} size="icon" />}
      {detached ? (
        <>
          {canStop && (
            <Button size="icon-sm" variant="ghost" aria-label={m.stop} title={session?.background.length ? m.stopTitleBackground : m.stopTitle} onClick={() => void stopProcess()}>
              <Power className="h-3.5 w-3.5" />
            </Button>
          )}
          <ChatWindowPinButton />
          <Button size="sm" variant="ghost" onClick={() => void reattachChatWindow()} title={m.recallTitle} aria-label={m.recall}>
            <SquareArrowOutDownLeft className="h-3.5 w-3.5" />
            <span className="hidden @2xl/sessionbar:inline">{m.recall}</span>
          </Button>
        </>
      ) : (
        <>
          <Button size={compact ? "icon" : "md"} variant="primary" className={cn("ml-1 h-9", compact ? "w-9" : "gap-1.5 px-2.5 @3xl:px-3.5")} aria-label={m.newSession} onClick={() => onSelect(null)} title={pane ? m.newInPane : m.newSessionTitle}>
            <Plus className="h-4 w-4" />
            {/* Its word goes first when the bar gets narrow; the button itself always stays. */}
            {!compact && <span className="hidden @3xl:inline">{m.new}</span>}
          </Button>
          <DeleteSessionDialog session={deleting} onClose={() => setDeleting(null)} />
          {session && <SummaryDialog key={session.id} sessionId={session.id} title={session.title} open={summary} onOpenChange={setSummary} />}
        </>
      )}
    </div>
  );

  // Under the bar of a project or a split pane the parts go up into it; a chat window has no such bar.
  if (slotted)
    return (
      <>
        <InBarSlot name="lead">{lead}</InBarSlot>
        <InBarSlot name="menu">{menu}</InBarSlot>
        <InBarSlot name="actions">{actions}</InBarSlot>
      </>
    );
  return (
    <Bar rule className="@container/sessionbar">
      {lead}
      <div className="flex-1" />
      {actions}
    </Bar>
  );
}
