import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { useVirtualizer, type VirtualItem } from "@tanstack/react-virtual";
import { Bot, History, ListTree, MessageSquareDashed, MessageSquarePlus, Search, Terminal, User } from "lucide-react";
import { AGENT_IDS, AGENT_NAMES, isTmpChat, type AgentId, type ExternalSession, type Project, type Session, type SessionEvent } from "@forge/protocol";
import { useOlderHistory, useSession, useSessionHistory, useSessions, useSettings } from "@/lib/queries";
import { isWorking } from "@/lib/working";
import { cn, relativeTime } from "@/lib/utils";
import { cardKey, useCardState } from "@/stores/card-state";
import { draftKey, useDrafts } from "@/stores/drafts";
import { toast } from "@/stores/toast";
import { shownSessions, splitActive, useUi, type SplitPane } from "@/stores/ui";
import { Button } from "@/components/ui/button";
import { LoadError } from "@/components/ui/load-error";
import { EmptyState } from "@/components/ui/misc";
import { ChatColumnSkeleton, ComposerSkeleton, Skeleton } from "@/components/ui/skeleton";
import { useMessageEdit } from "@/stores/message-edit";
import { Arrivals } from "@/lib/arrivals";
import { usePending, usePendingMessages } from "@/stores/pending-messages";
import { useInChatWindow } from "@/lib/chat-windows";
import { selectedSeed, useChatFindTarget } from "@/lib/chat-find";
import { addContextItems } from "@/lib/context-menu";
import { PendingMessages } from "./PendingMessages";
import { ChatFindBar, type FindRequest } from "./ChatFindBar";
import { CHAT_VIEWS, chatView, chooseChatView, filterChatItems, setChatView, useChatView } from "./chat-view";
import { focusItems, morphKeys } from "./focus-items";
import { captureRows, onBeforeViewChange, playMorph, type Shot } from "./view-morph";
import { FocusLayoutContext, type FocusLayout } from "./focus-layout";
import { questionMenuItems, QuestionRail } from "./QuestionRail";
import { InChatWindowPane } from "./InChatWindowPane";
import { appendStreaming, IncrementalItems, itemIndexForSeq, lastUserPrompt, leadAt, reuseStableItems, rowSpacing, startsAnswer, switchesOf, type ChatItem, type RowSpacing } from "./chat-items";
import { Composer } from "./Composer";
import { SessionBar } from "./SessionBar";
import { ChatSurface } from "./chat-surface";
import { ChatSlotContext, focusComposer, MAIN_SLOT, useChatUsage, type ChatSlot } from "./chat-slot";
import { FileLinkContext, type FileLinkTarget } from "./file-links";
import { warmMarkdown } from "./Markdown";
import { ItemView } from "./ChatItemView";
import { BackgroundIndicator, WorkingIndicator } from "./WorkingIndicator";
import { AgentPanel } from "./AgentPanel";
import { TaskThreadDialog } from "./TaskThread";
import { turnStartedAt } from "./working";
import { anchoredScrollTop, captureAnchor, type ScrollAnchor } from "./scroll-anchor";
import { FollowState, SCROLL_KEYS } from "./follow";
import { JumpToEnd, SETTLE_MS, useDragRelease, type JumpKind } from "./FollowScroll";
import { useExpandHold } from "./expand-hold";
import { endGlide, glide } from "./glide";
import { estimateRow, useMeasureAhead } from "./measure-ahead";
import { LeadMarker } from "./ChatRow";
import { AgentContext, agentOf, AgentMark, defaultAgent } from "@/lib/agents";
import { t } from "@/i18n";
import { PROFILE_INFO } from "@/components/projects/ProfileBadge";

/** Around the row jumped to. The user's messages are wider than their row: there the ring belongs to the box itself. */
const HIGHLIGHT =
  "[&_[data-message-box]]:ring-2 [&_[data-message-box]]:ring-accent/60 [&:not(:has([data-message-box]))]:ring-2 [&:not(:has([data-message-box]))]:ring-accent/60 [&:not(:has([data-message-box]))]:ring-offset-4 [&:not(:has([data-message-box]))]:ring-offset-bg";

/** The mark of whoever leads, in the gutter of the first entry of each answer, like the avatar of a chat. */
const LEADS = Object.fromEntries(AGENT_IDS.map((id) => [id, <AgentMark key={id} agent={id} size={20} />]));

const NO_EVENTS: SessionEvent[] = [];
const NO_STREAMING: Record<string, string> = {};
const NO_FOLDS: ReadonlySet<string> = new Set();
/** room above the first row for the "load older" button */
const OLDER_BAR_HEIGHT = 44;
const ROW_SPACING: Record<RowSpacing, string> = { first: "pt-5", turn: "pt-8", block: "pt-3.5", tight: "pt-1.5" };

/**
 * Where each thread was scrolled to and how tall its rows were, so switching sessions or tabs comes
 * back to the same place without rows jumping from estimated to measured height.
 */
const threadViews = new Map<string, { offset: number; pinned: boolean; measurements: VirtualItem[] }>();
const MAX_THREAD_VIEWS = 30;

function rememberView(sessionId: string, view: { offset: number; pinned: boolean; measurements: VirtualItem[] }) {
  threadViews.delete(sessionId);
  threadViews.set(sessionId, view);
  if (threadViews.size > MAX_THREAD_VIEWS) threadViews.delete(threadViews.keys().next().value!);
}

const toastNotFound = () => toast.error(t.chat.panel.entryNotFound, t.chat.panel.entryNotFoundDetail);

/**
 * `detached`: rendered as the only content of a chat window. `pane`: the chat of a further area of the split view,
 * with its own session; without it the panel shows the session the workspace has open for the project.
 */
export function ChatPanel({ project, detached = false, pane }: { project: Project; detached?: boolean; pane?: SplitPane }) {
  const mainActive = useUi((s) => s.activeSession[project.id] ?? null);
  const active = pane ? pane.active : mainActive;
  const setSplitPane = useUi((s) => s.setSplitPane);
  const paneId = pane?.id ?? null;
  const slot = useMemo<ChatSlot>(() => (paneId ? { pane: paneId, select: (projectId, id) => setSplitPane(paneId, projectId, id) } : MAIN_SLOT), [paneId, setSplitPane]);
  const fileLinks = useMemo<FileLinkTarget>(() => ({ projectId: project.id, root: project.path, pane: paneId }), [project.id, project.path, paneId]);
  const sessions = useSessions(project.id);
  const { sessionId, externalId } = splitActive(active);
  const external = externalId ? (sessions.data?.external.find((e) => e.claudeSessionId === externalId) ?? null) : null;
  const session = useSession(sessionId);
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  // Shown in a chat window: one live composer per session, so this window only points there.
  const elsewhere = useInChatWindow(sessionId) && !detached;
  // Until the auto-pick below has run, "Neue Session" would flash before the last session opens.
  const mainSettled = useUi((s) => project.id in s.activeSession);
  const settled = (pane ? !pane.pick : mainSettled) || sessions.isError;
  const shownElsewhere = useShownElsewhere(project.id, active);
  const key = draftKey(project.id, sessionId, external?.claudeSessionId, paneId);
  const settings = useSettings().data;
  const picked = useDrafts((s) => s.drafts[key]?.options.agent);
  const chat = sessionId ? session.data : external;
  const agent = active ? agentOf(chat) : (picked ?? defaultAgent(settings));
  // While the session loads, its fallback icon must not switch the usage card to Claude.
  const ready = settled && !detached && !!(active ? chat : picked || settings);
  const activateUsage = useChatUsage(paneId, key, ready ? agent : null);

  // Search in the chat (Ctrl+F, palette, context menu) instead of the WebView's find.
  const [find, setFind] = useState<FindRequest | null>(null);
  const openFind = useCallback((seed: string) => setFind((f) => ({ seed, n: (f?.n ?? 0) + 1 })), []);
  const closeFind = useCallback(() => {
    setFind(null);
    focusComposer(slot);
  }, [slot]);
  useChatFindTarget(surface, paneId, openFind);

  // First open of a project (in a split pane: opened without a session): pick the most recent session
  // instead of an empty chat, but not one that is on screen already.
  const didAutoSelect = useRef<string | null>(null);
  const picking = pane ? !!pane.pick : !mainSettled;
  useEffect(() => {
    if (!picking || !sessions.data) return;
    // A pane's pick flag goes with the choice; the main chat picks once per project.
    if (!paneId) {
      if (didAutoSelect.current === project.id) return;
      didAutoSelect.current = project.id;
    }
    const shown = shownSessions(useUi.getState());
    // Without any session the chat starts a new one, so the sidebar lists it as such.
    slot.select(project.id, sessions.data.sessions.find((s) => !shown.has(s.id))?.id ?? null);
  }, [picking, paneId, project.id, sessions.data, slot]);

  if (!settled) return <ChatPanelSkeleton detached={detached} />;

  return (
    <div
      ref={setSurface}
      data-split-pane={paneId ?? undefined}
      onPointerDownCapture={activateUsage}
      onFocusCapture={activateUsage}
      className="chat-surface relative flex h-full min-h-0 flex-col"
      onContextMenu={(e) => {
        if (e.target instanceof Element && e.target.closest("textarea, input")) return;
        const seed = selectedSeed(e.currentTarget);
        const current = sessionId ? chatView(sessionId) : null;
        const viewMenu = { all: t.chat.view.menuAll, focus: t.chat.view.menuFocus, prompts: t.chat.view.menuPrompts, answers: t.chat.view.menuAnswers };
        addContextItems(e, [
          { label: seed ? t.chat.find.menuFor(seed.length > 30 ? `${seed.slice(0, 30)}…` : seed) : t.chat.find.menu, icon: <Search className="h-3.5 w-3.5" />, hint: t.layout.actions.ctrl("F"), onSelect: () => openFind(seed) },
          ...(sessionId && current
            ? CHAT_VIEWS.filter((v) => v.id !== current).map((v) => ({ label: viewMenu[v.id], icon: <v.Icon className="h-3.5 w-3.5" />, onSelect: () => chooseChatView(sessionId, v.id) }))
            : []),
          ...(sessionId ? questionMenuItems(sessionId) : []),
        ]);
      }}
    >
      <ChatSlotContext.Provider value={slot}>
      <FileLinkContext.Provider value={fileLinks}>
      <ChatSurface.Provider value={surface}>
      <SessionBar
        project={project}
        session={session.data ?? null}
        external={external}
        sessions={sessions.data?.sessions ?? []}
        externals={sessions.data?.external ?? []}
        onSelect={(id) => slot.select(project.id, id)}
        detached={detached}
        inChatWindow={elsewhere}
        pane={pane}
        shownElsewhere={shownElsewhere}
      />
      {find && <ChatFindBar request={find} projectId={project.id} sessionId={sessionId} detached={detached} onClose={closeFind} />}
      {sessionId && elsewhere ? (
        <InChatWindowPane project={project} sessionId={sessionId} title={session.data?.title ?? null} />
      ) : sessionId ? (
        <AgentContext.Provider value={agent}>
          <SessionThread key={sessionId} sessionId={sessionId} session={session.data ?? null} project={project} />
        </AgentContext.Provider>
      ) : (
        <NewSessionPane project={project} external={external} agent={agent} draft={key} />
      )}
      </ChatSurface.Provider>
      </FileLinkContext.Provider>
      </ChatSlotContext.Provider>
    </div>
  );
}

/** Session bar, thread and composer in their final sizes, for while the project or its session choice loads. */
export function ChatPanelSkeleton({ detached = false }: { detached?: boolean }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Only a chat window draws the session's bar itself; elsewhere it sits in the bar of the area. */}
      {detached && (
        <div className="flex h-13 shrink-0 items-center gap-2 px-3.5" aria-hidden>
          <Skeleton className="h-5.5 w-5.5 rounded-md" />
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-40" />
        </div>
      )}
      <ChatColumnSkeleton />
    </div>
  );
}

/** Sessions of a project that another chat of the split view shows; their entries in the session picker are disabled. */
function useShownElsewhere(projectId: string, active: string | null): ReadonlySet<string> {
  const key = useUi((s) => {
    const shown = s.splitPanes.filter((p) => p.projectId === projectId && p.active).map((p) => p.active!);
    if (s.activeProjectId === projectId && s.activeSession[projectId]) shown.push(s.activeSession[projectId]!);
    return shown.filter((id) => id !== active).sort().join("\n");
  });
  return useMemo(() => new Set(key ? key.split("\n") : []), [key]);
}

function NewSessionPane({ project, external, agent, draft: key }: { project: Project; external: ExternalSession | null; agent: AgentId; draft: string }) {
  // The first message of a session that is being started shows right away.
  const pending = usePending(key);
  return (
    <>
      <div className="min-h-0 flex-1 animate-view-in overflow-y-auto">
        {pending.length ? (
          <PendingMessages items={pending} />
        ) : external ? (
          <EmptyState icon={<Terminal className="h-9 w-9" />} title={t.chat.panel.resumeTitle}>
            {t.chat.panel.resumeBody(external.summary, relativeTime(external.lastModified), external.gitBranch)}
          </EmptyState>
        ) : isTmpChat(project) ? (
          <EmptyState icon={<MessageSquareDashed className="h-9 w-9" />} title={t.workspace.tempChat.newTitle}>
            {t.workspace.tempChat.newBody}
          </EmptyState>
        ) : (
          <EmptyState icon={<MessageSquarePlus className="h-9 w-9" />} title={t.chat.panel.newSessionTitle(project.name)}>
            {(agent === "claude" ? t.chat.panel.newSessionBody : t.chat.panel.newSessionBodyOther(AGENT_NAMES[agent]))(PROFILE_INFO[project.profile].label)}
          </EmptyState>
        )}
      </div>
      {/* Keyed per project and terminal session: local composer state must not carry over to another project. */}
      <Composer key={key} project={project} session={null} resumeClaudeSessionId={external?.claudeSessionId} resumeAgent={external?.agent} />
    </>
  );
}

/** The row to hold on to when the view changes: the topmost one that both views show, or the prompt it belongs to. */
function stayingRow(before: readonly ChatItem[], after: readonly ChatItem[], picture: Shot): { index: number; top: number } | null {
  const at = new Map(after.map((it, i) => [it.key, i]));
  for (const row of picture.rows) {
    const index = at.get(row.keys[0]!);
    if (index !== undefined && row.box.top >= 0) return { index, top: row.box.top };
  }
  const first = picture.rows[0]?.keys[0];
  for (let i = before.findIndex((it) => morphKeys(it).includes(first ?? "")); i >= 0; i--) {
    const index = at.get(before[i]!.key);
    if (index !== undefined && before[i]!.kind === "user") return { index, top: 24 };
  }
  return null;
}

/** as long as .animate-row-in runs */
const ROW_IN_MS = 400;

function SessionThread({ sessionId, session, project }: { sessionId: string; session: Session | null; project: Project }) {
  const { buffer, error, retry } = useSessionHistory(sessionId);
  const events = buffer?.events ?? NO_EVENTS;
  const streaming = buffer?.streaming ?? NO_STREAMING;
  // Deltas only change `streaming`; the event items (and their identity) stay as they are.
  const previous = useRef<ChatItem[]>([]);
  const [builder] = useState(() => new IncrementalItems());
  const eventItems = useMemo(() => (previous.current = reuseStableItems(previous.current, builder.build(events))), [builder, events]);
  const allItems = useMemo(() => appendStreaming(eventItems, streaming), [eventItems, streaming]);
  // Only prompts or only answers: the rows of that view; everything else works on them as on the whole chat.
  const [view, setView] = useChatView(sessionId);
  const filtered = useMemo(() => filterChatItems(allItems, view), [allItems, view]);
  const agent = agentOf(session);
  // Rows from before a change of provider keep the mark and the name of the one that wrote them.
  const switches = useMemo(() => switchesOf(eventItems), [eventItems]);
  const working = isWorking(session?.status);
  const inFocus = view === "focus";
  const [openFolds, setOpenFolds] = useCardState<ReadonlySet<string>>(cardKey(sessionId, "chat", "folds"), NO_FOLDS);
  // Rows keep their identity while unchanged: a text that streams in must not render the lines above it again.
  const previousFocus = useRef<ChatItem[]>([]);
  const focusRows = useMemo(
    () => (previousFocus.current = inFocus ? reuseStableItems(previousFocus.current, focusItems(allItems, working, openFolds)) : []),
    [inFocus, allItems, working, openFolds],
  );
  const items = inFocus ? focusRows : filtered.items;
  const retryPrompt = useMemo(() => lastUserPrompt(events), [events]);
  const startedAt = useMemo(() => (working ? (turnStartedAt(events) ?? session?.updatedAt ?? null) : null), [working, events, session?.updatedAt]);
  const [retryText, setRetryText] = useState<string | null>(null);
  const retryLast = useCallback(() => setRetryText(retryPrompt), [retryPrompt]);
  const onRetry = retryPrompt && !working ? retryLast : undefined;
  const clearRetry = useCallback(() => setRetryText(null), []);

  // The answers above the visible ones are parsed while nothing happens, so scrolling up finds them ready.
  const warm = !!buffer?.loaded && !working;
  useEffect(() => {
    if (!warm) return;
    const texts = previous.current.flatMap((it) => (it.kind === "assistant" ? [it.text] : []));
    return warmMarkdown(texts.reverse().slice(0, 150));
  }, [warm]);

  // Sent but not yet echoed by the sidecar; dropped as soon as the real message is in the buffer.
  const pending = usePending(sessionId);
  useEffect(() => usePendingMessages.getState().settle(sessionId, events), [sessionId, events]);

  // Rows that arrive while the thread is open slide in once; loaded history does not.
  const [arrivals] = useState(() => new Arrivals(ROW_IN_MS));
  if (buffer?.loaded && !arrivals.isPrimed) arrivals.prime(allItems.map((it) => it.key));

  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  /** Height of the composer and the lines above it; the chat runs on beneath them. */
  const [dock, setDock] = useState(0);
  const dockRef = useCallback((el: HTMLDivElement | null) => {
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => setDock(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  /** "new": content grew while scrolled up; "end": far from the end. Shows the jump button. */
  const [jump, setJump] = useState<JumpKind | null>(null);
  const [saved] = useState(() => threadViews.get(sessionId));
  const [follow] = useState(() => new FollowState(saved?.pinned ?? true));
  // New output must not push the prompt that is being edited out of view.
  const editing = useMessageEdit((s) => s.target?.sessionId === sessionId);
  useEffect(() => {
    if (editing) follow.unpin();
  }, [editing, follow]);
  // Leaving the thread: keep position and row heights for the next visit. The position comes from
  // onScroll: React has already detached scrollRef when the cleanup below runs on unmount.
  const offset = useRef(saved && !saved.pinned ? saved.offset : 0);
  const { rangeExtractor, measuring } = useMeasureAhead(scrollRef, items, !!buffer?.loaded);
  const virtualizer = useVirtualizer({
    // Off until the history is there: only then the place to start at is known.
    enabled: !!buffer?.loaded,
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (i) => estimateRow(items[i]),
    overscan: 8,
    rangeExtractor,
    getItemKey: (i) => items[i]!.key,
    paddingStart: buffer?.hasOlder ? OLDER_BAR_HEIGHT : 0,
    initialMeasurementsCache: saved?.measurements,
    // At the end from the first picture on. Starting at the top built the first rows only to throw them away.
    initialOffset: () => (follow.pinned ? (saved?.measurements.at(-1)?.end ?? items.reduce((h, it) => h + estimateRow(it), 0)) : offset.current),
  });
  // At the end the chat holds itself there (the ResizeObserver below), once per frame. The virtualizer would do it
  // too, row by row as each one is measured, with a layout for every row.
  // A card the user opens keeps its first line in place in the same way.
  const [, place] = useReducer((n: number) => n + 1, 0);
  const hold = useExpandHold(scrollRef, follow, {
    covered: () => parseFloat(contentRef.current?.style.paddingBottom ?? "") || 0,
    reveal: !inFocus,
    // The virtualizer renders a new height only after the picture: the rows below would run a frame behind the card.
    onStep: () => flushSync(place),
    onStart: () => holdOnMeasure(),
    onEnd: (atEnd) => {
      holdOnMeasure();
      if (atEnd) setJump(null);
    },
  });
  const holdOnMeasure = useCallback(() => {
    virtualizer.shouldAdjustScrollPositionOnItemSizeChange = follow.pinned || hold.active() ? () => false : undefined;
  }, [virtualizer, follow, hold]);
  useLayoutEffect(holdOnMeasure, [holdOnMeasure]);
  /** The questions on screen for the rail, by seq: the one the topmost row belongs to, to the last one visible. */
  const visibleQuestions = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return null;
    // What the virtualizer already knows: asking the element would force a layout on every frame of a scroll.
    const top = virtualizer.scrollOffset ?? el.scrollTop;
    const bottom = top + (virtualizer.scrollRect?.height ?? el.clientHeight);
    const rows = virtualizer.getVirtualItems().filter((v) => v.end > top && v.start < bottom);
    const asked = (from: number | undefined) => {
      for (let i = from ?? -1; i >= 0; i--) {
        const it = items[i];
        if (it?.kind === "user" && !it.auto) return it.seq;
      }
      return null;
    };
    const to = asked(rows.at(-1)?.index);
    return to === null ? null : { from: asked(rows[0]?.index) ?? to, to };
  }, [items, virtualizer]);
  useEffect(
    () => () => rememberView(sessionId, { offset: offset.current, pinned: follow.pinned, measurements: virtualizer.measurementsCache }),
    [sessionId, virtualizer, follow],
  );

  // Older rows land above the viewport: keep the row that was at the top in the same place.
  const anchor = useRef<ScrollAnchor | null>(null);
  const { hasOlder, loading: loadingOlder, loadOlder, loadUntil } = useOlderHistory(sessionId, () => {
    const el = scrollRef.current;
    anchor.current = el ? captureAnchor(virtualizer.getVirtualItems(), el.scrollTop) : null;
  });
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const a = anchor.current;
    if (!el || !a) return;
    anchor.current = null;
    const i = items.findIndex((it) => it.key === a.key);
    // getVirtualItems brings the measurements up to date with the new rows.
    virtualizer.getVirtualItems();
    const top = anchoredScrollTop(a, i >= 0 ? virtualizer.measurementsCache[i] : undefined);
    if (top !== null) el.scrollTop = top;
  }, [events, items, virtualizer]);

  // A search hit asked for this session: scroll to the message once the history is there.
  const focus = useUi((s) => s.focusEvent);
  const [highlight, setHighlight] = useState<string | null>(null);
  // The row of the last hit stays marked for the search in the chat (stronger marks inside it).
  const [focused, setFocused] = useState<string | null>(null);
  const oldestSeq = events[0]?.seq;
  /** The jump asked for last: one that had to load older pages must not take the chat back from a later one. */
  const wanted = useRef(focus);
  useEffect(() => {
    if (!focus || focus.sessionId !== sessionId || !buffer?.loaded) return;
    // A hit may be a row the view hides: back to the whole chat, then this runs again with all rows.
    const inView = view === "all" || (view === "focus" && items.some((it) => (it.kind === "user" || it.kind === "assistant") && it.seq === focus.seq));
    if (!inView) {
      setChatView(sessionId, "all");
      return;
    }
    useUi.getState().setFocusEvent(null);
    wanted.current = focus;
    follow.unpin();
    if (oldestSeq !== undefined && focus.seq < oldestSeq) {
      // The hit is older than the loaded pages: page back to it, then focus it again.
      void loadUntil(focus.seq).then((found) => {
        if (wanted.current !== focus) return;
        if (found) useUi.getState().setFocusEvent(focus);
        else if (found === false) toastNotFound();
      });
      return;
    }
    const i = itemIndexForSeq(items, focus.seq);
    if (i < 0) {
      toastNotFound();
      return;
    }
    virtualizer.scrollToIndex(i, { align: "center" });
    // Item heights are measured while scrolling; a second pass lands on the final position.
    requestAnimationFrame(() => virtualizer.scrollToIndex(i, { align: "center" }));
    setHighlight(items[i]!.key);
    setFocused(items[i]!.key);
  }, [focus, sessionId, buffer?.loaded, items, virtualizer, oldestSeq, loadUntil, follow, view]);

  // The picture of the rows before the view changes, and what ends a movement that still runs.
  const shot = useRef<Shot | null>(null);
  const endMorph = useRef<(() => void) | null>(null);
  useEffect(() => onBeforeViewChange(() => void (shot.current = captureRows(scrollRef.current))), []);
  useEffect(() => () => endMorph.current?.(), []);

  const focusLayout = useMemo<FocusLayout | null>(
    () =>
      inFocus
        ? {
            hold: () => follow.unpin(),
            toggleFold: (key) => {
              follow.unpin();
              shot.current = captureRows(scrollRef.current);
              setOpenFolds((open) => {
                const next = new Set(open);
                if (!next.delete(key)) next.add(key);
                return next;
              });
            },
          }
        : null,
    // The setter only depends on the session, and the thread is keyed by it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inFocus, follow],
  );

  // Another view keeps the place: at the end it stays there, further up the text being read stays under the
  // eyes. The rows on screen move to their new shape; a fold that opens or closes does the same.
  const shape = useRef({ view, openFolds, rows: items });
  useLayoutEffect(() => {
    const before = shape.current;
    shape.current = { view, openFolds, rows: items };
    const switched = before.view !== view;
    if (!switched && before.openFolds === openFolds) return;
    const el = scrollRef.current;
    const picture = shot.current;
    shot.current = null;
    endMorph.current?.();
    endGlide(rowsRef.current);
    if (!el) return;
    const place = switched && !follow.pinned && picture ? stayingRow(before.rows, items, picture) : null;
    if (switched && !place) {
      follow.pin();
      setJump(null);
    }
    const settle = () => {
      if (place) {
        const start = virtualizer.measurementsCache[place.index]?.start;
        const row = el.querySelector(`[data-index="${place.index}"] [data-morph]`);
        // Measured where the row is there already, estimated until then.
        if (row) el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top - place.top;
        else if (start !== undefined) el.scrollTop = start - place.top;
      } else if (follow.pinned) el.scrollTop = el.scrollHeight;
    };
    if (picture && contentRef.current) endMorph.current = playMorph(el, contentRef.current, picture, settle);
    else settle();
  }, [view, openFolds, items, follow, virtualizer]);
  useEffect(() => {
    if (!highlight) return;
    const t = setTimeout(() => setHighlight(null), 2500);
    return () => clearTimeout(t);
  }, [highlight]);

  // Follow new content only while pinned, and only when the content actually grew. Scrolling
  // on every render fought the user (the virtualizer re-renders during a scroll before onScroll
  // runs), and reading scrollHeight on every streamed token forced a layout each time. A
  // ResizeObserver reports growth once per frame instead. The thread itself is observed too: when
  // the composer grows (approval or plan card), the visible area shrinks and the end moves out of view.
  const loaded = !!buffer?.loaded;
  useDragRelease(follow);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const content = contentRef.current;
    if (!el || !content) return;
    let lastHeight = 0;
    let lastViewport = 0;
    const openedAt = performance.now();
    const onResize = () => {
      // Without the room for the dock: a composer that grows is no new message.
      const under = parseFloat(content.style.paddingBottom) || 0;
      const h = content.offsetHeight - under;
      const viewport = el.clientHeight - under;
      const grew = h > lastHeight;
      if (hold.active()) {
        // The user opens or closes a card: nothing new at the end.
      } else if (follow.pinned && (grew || viewport < lastViewport)) {
        el.scrollTop = el.scrollHeight;
        if (lastHeight > viewport && !measuring.current && performance.now() - openedAt > SETTLE_MS) glide(rowsRef.current, h - lastHeight);
      }
      else if (!follow.pinned && lastHeight > 0 && grew) setJump("new");
      lastHeight = h;
      lastViewport = viewport;
    };
    onResize();
    const ro = new ResizeObserver(onResize);
    ro.observe(content);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loaded, follow, hold, measuring]);

  if (!buffer?.loaded) {
    if (error) {
      return (
        <LoadError query={{ error, refetch: retry }} title={t.chat.panel.historyFailed} instead className="flex-1 justify-center p-6" />
      );
    }
    return <ChatColumnSkeleton focus={inFocus} />;
  }

  const jumpToEnd = () => {
    const el = scrollRef.current;
    if (!el) return;
    follow.pin();
    setJump(null);
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  };

  return (
    <div className="@container/thread relative flex min-h-0 flex-1" style={{ "--dock": `${dock}px` } as CSSProperties}>
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {view !== "all" && !inFocus && (
        <div className="mx-auto mb-1 flex shrink-0 animate-fade-in items-center justify-center gap-3 rounded-full border border-border bg-surface-2 px-4 py-1 text-small shadow-xs" role="status">
          <span className="text-muted">{t.chat.view.banner(view === "prompts" ? t.chat.view.bannerPrompts : t.chat.view.bannerAnswers, items.length, allItems.length)}</span>
          <button type="button" className="font-medium text-accent hover:underline" onClick={() => setView("all")}>
            {t.chat.view.showAll}
          </button>
        </div>
      )}
      {/* Reaches down behind the dock (composer), so the chat runs on blurred beneath it. */}
      <div className="relative flex min-h-0 flex-1 animate-view-in flex-col" style={{ marginBottom: -dock }}>
      <div
        ref={scrollRef}
        data-chat-thread
        className="chat-fade-top min-h-0 flex-1 overflow-y-auto will-change-scroll"
        onWheel={(e) => follow.wheel(e.deltaY, performance.now())}
        onKeyDown={(e) => {
          if (SCROLL_KEYS.has(e.key)) follow.userInput(performance.now());
        }}
        onClickCapture={hold.onClickCapture}
        onTouchMove={() => follow.userInput(performance.now())}
        onPointerDown={(e) => {
          // A press on the scroll container itself, not on a row, is a press on its scrollbar.
          if (e.target === e.currentTarget) follow.setDragging(true);
        }}
        onScroll={(e) => {
          const el = e.currentTarget;
          offset.current = el.scrollTop;
          // Set directly: a state update here would re-render the thread on every scroll frame.
          el.toggleAttribute("data-scrolled", el.scrollTop > 0);
          const hint = follow.scrolled(el.scrollTop, el.scrollHeight, el.clientHeight, performance.now());
          holdOnMeasure();
          if (hint === "pinned") setJump(null);
          else if (hint === "far") setJump((j) => j ?? "end");
        }}
      >
        <FocusLayoutContext.Provider value={focusLayout}>
        <div ref={contentRef} className={cn("overflow-y-clip", inFocus && "chat-lane chat-lane-focus")} style={{ paddingBottom: dock }}>
          {/* Rows on their way up (glide) are clipped above: they must not count as more to scroll. */}
          <div ref={rowsRef}>
          <div className="relative w-full" style={{ height: virtualizer.getTotalSize() + 24 }}>
            {hasOlder && (
              <div className="absolute inset-x-0 top-0 flex items-end justify-center" style={{ height: OLDER_BAR_HEIGHT }}>
                <Button size="sm" variant="outline" loading={loadingOlder} onClick={() => void loadOlder()}>
                  <History className="h-3.5 w-3.5" /> {t.chat.panel.loadOlder}
                </Button>
              </div>
            )}
            {virtualizer.getVirtualItems().map((v) => {
              const item = items[v.index]!;
              const turnStart = filtered.turnStarts.has(item.key);
              const lead = leadAt(switches, item.ts, agent);
              const seq = view !== "all" && !inFocus && (item.kind === "user" || item.kind === "assistant") ? item.seq : null;
              return (
                <div
                  key={v.key}
                  data-index={v.index}
                  ref={virtualizer.measureElement}
                  className={cn("group/row absolute left-0 right-0 pl-6 pr-9 [contain:layout]", ROW_SPACING[turnStart && v.index > 0 ? "turn" : rowSpacing(items[v.index - 1], item)], inFocus && "px-6")}
                  style={{ transform: `translateY(${v.start}px)` }}
                >
                  <div
                    data-morph={morphKeys(item).join(" ")}
                    data-morph-kind={item.kind}
                    data-find-current={focused === item.key || undefined}
                    className={cn(
                      "relative rounded-md transition-shadow duration-500",
                      highlight === item.key && HIGHLIGHT,
                      arrivals.isNew(String(v.key)) && "animate-row-in",
                    )}
                  >
                    <AgentContext.Provider value={lead}>
                      <LeadMarker.Provider value={!inFocus && (view === "answers" ? turnStart : startsAnswer(items[v.index - 1], item)) ? LEADS[lead] : null}>
                        <ItemView item={item} sessionId={sessionId} live={!!session?.live} projectDir={session?.cwd ?? project.path} onRetry={onRetry} />
                      </LeadMarker.Provider>
                    </AgentContext.Provider>
                    {seq !== null && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="absolute -top-1 right-0 h-6 px-2 text-small opacity-0 shadow-sm transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100"
                        title={t.chat.view.showInHistoryTitle}
                        onClick={() => useUi.getState().setFocusEvent({ sessionId, seq })}
                      >
                        <ListTree className="h-3.5 w-3.5" /> {t.chat.view.showInHistory}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {view !== "all" && !inFocus && !items.length && (
            <EmptyState icon={view === "prompts" ? <User className="h-9 w-9" /> : <Bot className="h-9 w-9" />} title={view === "prompts" ? t.chat.view.emptyPrompts : t.chat.view.emptyAnswers} />
          )}
          {pending.length > 0 && view !== "answers" && <PendingMessages items={pending} focus={inFocus} />}
          {!!session?.background.length && <BackgroundIndicator tasks={session.background} sessionId={sessionId} />}
          </div>
        </div>
        </FocusLayoutContext.Provider>
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0" style={{ bottom: dock }}>
      {/* In the prompts view the questions are the rows themselves. */}
      {(view === "all" || inFocus) && <QuestionRail sessionId={sessionId} items={eventItems} hasOlder={hasOlder} oldestSeq={oldestSeq} scrollRef={scrollRef} visible={visibleQuestions} onEnd={jumpToEnd} />}
      {jump && <JumpToEnd kind={jump} onClick={jumpToEnd} />}
      </div>
      </div>
      <div ref={dockRef} className="relative z-10 shrink-0">
      <div aria-hidden className="dock-veil" />
      {/* Outside the scroll area: the line stays right above the composer, however short the chat is. */}
      {startedAt && <WorkingIndicator quiet={inFocus} startedAt={startedAt} subagents={session?.subagents} sessionId={sessionId} retry={session?.retry} thinkingTokens={session?.thinkingTokens} thinking={session?.thinking} />}
      {/* Without the session its composer would be the one of a new session, and Enter would start one. */}
      <div className={cn("chat-lane chat-lane-move shrink-0", inFocus && "chat-lane-focus")}>
        {session ? <Composer project={project} session={session} prefill={retryText} onPrefillConsumed={clearRetry} /> : <ComposerSkeleton />}
      </div>
      </div>
      <TaskThreadDialog sessionId={sessionId} projectDir={session?.cwd ?? project.path} />
    </div>
    <AgentPanel sessionId={sessionId} session={session} events={buffer.events} projectDir={session?.cwd ?? project.path} />
    </div>
  );
}
