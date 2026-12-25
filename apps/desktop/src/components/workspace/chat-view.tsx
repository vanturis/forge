import { Bot, Check, FileCode, ListTree, Sparkles, User } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Settings } from "@forge/protocol";
import { call, keys, queryClient, useSettings } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { toast } from "@/stores/toast";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { useLayoutEffect, useRef } from "react";
import { cardKey, useCardStore } from "@/stores/card-state";
import { contextItems } from "@/lib/context-menu";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/misc";
import { ACTIVE_TINT } from "@/components/ui/bar";
import type { ChatItem } from "./chat-items";
import { announceViewChange } from "./view-morph";

/** What the chat shows: everything, the focus view (texts, work as single lines, no code), only the user's prompts, only Claude's answers (text, no tools), or the file edited last. */
export type ChatView = "all" | "focus" | "prompts" | "answers" | "files";

export const CHAT_VIEWS: ReadonlyArray<{ id: ChatView; Icon: LucideIcon; label: string; title: string }> = [
  { id: "all", Icon: ListTree, label: t.chat.view.all, title: t.chat.view.allTitle },
  { id: "focus", Icon: Sparkles, label: t.chat.view.focus, title: t.chat.view.focusTitle },
  { id: "prompts", Icon: User, label: t.chat.view.prompts, title: t.chat.view.promptsTitle },
  { id: "answers", Icon: Bot, label: t.chat.view.answers, title: t.chat.view.answersTitle },
  { id: "files", Icon: FileCode, label: t.chat.view.files, title: t.chat.view.filesTitle },
];

const viewKey = (sessionId: string) => cardKey(sessionId, "chat", "view");

const usual = (settings: Settings | undefined): ChatView => (settings?.focusChat ? "focus" : "all");

/** The view of a session: its own choice, kept while FORGE runs, otherwise the mode of the settings. */
export function useChatView(sessionId: string): [ChatView, (v: ChatView) => void] {
  const own = useCardStore((s) => s.values.get(viewKey(sessionId))) as ChatView | undefined;
  const settings = useSettings().data;
  return [own ?? usual(settings), (v) => chooseChatView(sessionId, v)];
}

export function chatView(sessionId: string): ChatView {
  return (useCardStore.getState().values.get(viewKey(sessionId)) as ChatView | undefined) ?? usual(queryClient.getQueryData<Settings>(keys.settings));
}

/** Only for this session, e.g. to show a search hit the current view hides. */
export function setChatView(sessionId: string, view: ChatView) {
  useCardStore.getState().set(viewKey(sessionId), view);
}

/**
 * The user picks a view. Focus and the whole chat are a mode: saved in the settings and used for every
 * session. The others are a short look at one session.
 */
export function chooseChatView(sessionId: string, view: ChatView) {
  if (view !== chatView(sessionId)) announceViewChange();
  const before = queryClient.getQueryData<Settings>(keys.settings);
  if ((view !== "focus" && view !== "all") || !before) return setChatView(sessionId, view);
  // Without a choice of its own the session follows the mode.
  useCardStore.getState().set(viewKey(sessionId), undefined);
  const focusChat = view === "focus";
  if (before.focusChat === focusChat) return;
  queryClient.setQueryData(keys.settings, { ...before, focusChat });
  call("settings.update", { focusChat })
    .then((saved) => queryClient.setQueryData(keys.settings, saved))
    .catch((e: unknown) => {
      queryClient.setQueryData(keys.settings, before);
      toast.error(t.layout.actions.settingNotSaved, errorMessage(e));
    });
}

export interface FilteredItems {
  items: ChatItem[];
  /** keys of answers that open a turn (a prompt came before them): they get Claude's marker and the turn spacing */
  turnStarts: ReadonlySet<string>;
}

/**
 * The rows of a view. Prompts are the user's messages (also those FORGE sent); answers are Claude's texts
 * of the main conversation, tool calls and FORGE's cards are left out.
 */
export function filterChatItems(items: ChatItem[], view: ChatView): FilteredItems {
  if (view === "all" || view === "focus") return { items, turnStarts: EMPTY };
  const out: ChatItem[] = [];
  const turnStarts = new Set<string>();
  let afterPrompt = true;
  for (const it of items) {
    if (it.kind === "user") {
      afterPrompt = true;
      if (view === "prompts") out.push(it);
    } else if (it.kind === "assistant" && view === "answers" && it.text.trim()) {
      if (afterPrompt) turnStarts.add(it.key);
      afterPrompt = false;
      out.push(it);
    }
  }
  return { items: out, turnStarts };
}

const EMPTY: ReadonlySet<string> = new Set();

/**
 * One button for the mode: the whole chat or the focus view. While a short look (only prompts, only
 * answers, a file) is open it shows that view, and a click ends it. A right click offers all of them.
 */
export function FocusToggle({ sessionId }: { sessionId: string }) {
  const [view, setView] = useChatView(sessionId);
  const on = view !== "all";
  const shown = CHAT_VIEWS.find((v) => v.id === (on ? view : "focus"))!;
  return (
    <Tooltip content={on ? t.chat.view.allTitle : shown.title}>
      <Button
        size="icon"
        variant="ghost"
        className={cn("shrink-0", on && "bg-surface-3 text-accent hover:text-accent")}
        aria-pressed={on}
        aria-label={shown.label}
        onClick={() => setView(on ? "all" : "focus")}
        onContextMenu={contextItems(() => CHAT_VIEWS.map((v) => ({ label: v.label, icon: v.id === view ? <Check className="h-3.5 w-3.5" /> : <v.Icon className="h-3.5 w-3.5" />, onSelect: () => setView(v.id) })))}
      >
        <shown.Icon className="h-4 w-4" />
      </Button>
    </Tooltip>
  );
}

/** Small buttons in the bar of a chat window, one per view. */
export function ChatViewToggle({ sessionId, compact }: { sessionId: string; compact: boolean }) {
  const [view, setView] = useChatView(sessionId);
  const tray = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  // One pill slides from choice to choice; measured, because the labels come and go with the width of the bar.
  useLayoutEffect(() => {
    const el = tray.current;
    if (!el) return;
    const place = () => {
      const on = el.querySelector<HTMLElement>('[aria-checked="true"]');
      if (pill.current) Object.assign(pill.current.style, on ? { left: `${on.offsetLeft}px`, width: `${on.offsetWidth}px`, opacity: "1" } : { opacity: "0" });
    };
    place();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);
  return (
    // The tray of the tab rows (TabBar), as a radio group: the choice filters the chat, it does not switch a panel.
    <div ref={tray} role="radiogroup" aria-label={t.chat.view.group} className="relative flex shrink-0 items-center gap-0.5 rounded-md p-0.5">
      <span ref={pill} aria-hidden className={cn("absolute inset-y-0.5 rounded-sm opacity-0 transition-[left,width] duration-400 ease-morph", ACTIVE_TINT)} />
      {CHAT_VIEWS.map((v) => (
        <Tooltip key={v.id} content={v.title}>
          <button
            type="button"
            role="radio"
            aria-checked={view === v.id}
            aria-label={v.label}
            onClick={() => setView(v.id)}
            className={cn(
              "relative flex h-[30px] min-w-[30px] items-center justify-center gap-1.5 rounded-sm px-2 text-body transition-colors duration-200",
              view === v.id ? "text-fg [&>svg]:text-accent" : "text-muted hover:text-fg",
            )}
          >
            <v.Icon className="h-3.5 w-3.5" />
            {/* Labels only where the session bar has room (container sessionbar in SessionBar). */}
            {!compact && v.id !== "all" && <span className="hidden @3xl/sessionbar:inline">{v.label}</span>}
          </button>
        </Tooltip>
      ))}
    </div>
  );
}
