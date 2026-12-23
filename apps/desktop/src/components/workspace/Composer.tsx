import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUp, ImagePlus, ListTodo, Paperclip, Square } from "lucide-react";
import { findProjectMentions, findTemplates, matchMentionTargets, matchModels, modelQueryAt, AGENT_NAMES, mentionQueryAt, mentionText, suggestTemplates, templatePlaceholders, type Project, type ProjectWithStatus, type PromptTemplate, type AgentId, type Session, type TextSpan, takesMessagesWhileWorking } from "@forge/protocol";
import { useSettings, useTemplates } from "@/lib/queries";
import { isWorking } from "@/lib/working";
import { cn } from "@/lib/utils";
import { COMPOSER_HISTORY_EVENT, composerHistory, rememberSent, searchComposerHistory, showKeyHints } from "@/stores/composer-history";
import { addContextItems } from "@/lib/context-menu";
import { draftKey, NO_PLAIN, useDrafts } from "@/stores/drafts";
import { useImageDialog } from "@/stores/image-dialog";
import { Button } from "@/components/ui/button";

import { Kbd, Tooltip } from "@/components/ui/misc";
import { CONTEXT_SHOWN_FROM, ContextMeter } from "./ContextMeter";
import { SessionUsageMeter } from "@/components/usage/SessionUsage";
import { LongSessionHint } from "./handoff";
import { RateLimitBadge } from "./RateLimitBadge";

import { AttachmentList } from "./AttachmentList";
import { ComposerHistoryMenu } from "./ComposerHistoryMenu";
import { CLEAR_COMMANDS, isClearCommand, SlashCommandMenu, useSlashCommands, type Command } from "./SlashCommandMenu";
import { InfoCommandDialog, infoCommand, INFO_COMMANDS, type InfoCommand } from "./InfoCommandDialog";
import { useAttachments } from "./useAttachments";
import { DictationButton, DictationToggleBar } from "./DictationButton";
import { DICTATION_TOGGLE_EVENT } from "@/stores/dictation";
import { toast } from "@/stores/toast";
import { useDictation } from "./useDictation";
import { compactSession, stopSession, useComposerOptions, useSendMessage } from "./useSendMessage";
import { takesFocus, composerInputId, useChatSlot } from "./chat-slot";
import { hasUltrathink } from "./ultrathink";
import { ModelSuggestions, nameMenu, plainMark, ProviderChoiceBar, providerMark, useNameableProviders, useNamedProviders, withModel, withPlain, type ProviderModel } from "./provider-mentions";
import { composerMention, mergeMentions, ProjectMentionMenu, useMentionTargets, withMentions } from "./project-mentions";
import { insertMention, MENTION_INSERT_EVENT } from "@/lib/project-mention";
import { ArchivedBar } from "./SessionArchive";
import { ModelMenu } from "./ModelMenu";
import { useModelChoice } from "./useModelChoice";
import { agentText } from "@/lib/agents";
import { SideAnswerCard, sideQuestionText, useSideQuestion } from "./SideQuestion";
import { TemplateSuggestions } from "@/components/templates/TemplateSuggestions";
import { TemplateFillDialog } from "@/components/templates/TemplateFillDialog";
import { t } from "@/i18n";

/** Words of the trade the speech service should expect; the project adds its name and stack. */
const DICTATION_TERMS = ["FORGE", "Claude", "Claude Code", "Commit", "Branch", "Pull Request", "Merge", "Deploy", "Worktree", "TypeScript", "JavaScript", "React", "Next.js", "Node", "pnpm", "API", "Endpoint", ...t.chat.composer.dictationTerms, "Refactoring", "Bug", "Diff", "Session"];
const NO_TEMPLATES: PromptTemplate[] = [];
const NO_PROVIDERS: AgentId[] = [];
const NO_MODELS: ProviderModel[] = [];
/** "#" and a word: the user asks for templates directly. */
const TEMPLATE_PREFIX = /^#[^\s#]*$/;

/** Space held this long is dictation; a typed space is up again well before, also when typing slowly. */
const HOLD_MS = 380;

/** Puts dictated text in place of the selection, with a space to its neighbours; `caret` lands after it. */
export function insertSpoken(cur: string, from: number, to: number, spoken: string): { text: string; caret: number } {
  const before = cur.slice(0, from);
  const after = cur.slice(to);
  const lead = before && !/\s$/.test(before) ? " " : "";
  const trail = after && !/^\s/.test(after) ? " " : "";
  return { text: before + lead + spoken + trail + after, caret: (before + lead + spoken).length };
}

/**
 * Where `segment`, written at `from` into `written`, stands in `cur` after the user typed before or
 * after it; -1 when the edit touched the segment itself.
 */
export function findLive(written: string, from: number, segment: string, cur: string): number {
  if (cur === written) return from;
  let head = 0;
  while (head < written.length && head < cur.length && written[head] === cur[head]) head++;
  if (head >= from + segment.length) return from;
  let tail = 0;
  while (tail < written.length - head && tail < cur.length - head && written[written.length - 1 - tail] === cur[cur.length - 1 - tail]) tail++;
  if (written.length - tail > from) return -1;
  const at = from + cur.length - written.length;
  return at >= 0 && cur.slice(at, at + segment.length) === segment ? at : -1;
}

interface LiveAnchor {
  /** the text around the cursor at the first word */
  before: string;
  after: string;
  /** what the field held after the last update; null before the first */
  written: string | null;
  /** the live words with the spaces put around them, at `before.length` in `written` */
  segment: string;
  /** where the cursor was put after the last update; null while not set (field not focused, frame pending) */
  caret: number | null;
  /** the cursor left the live words (click, arrow keys): they stay as they are until the end */
  detached: boolean;
}

interface ComposerProps {
  project: Project;
  session: Session | null;
  resumeClaudeSessionId?: string;
  /** whose conversation that is; missing: Claude Code's */
  resumeAgent?: AgentId;
  prefill?: string | null;
  onPrefillConsumed?: () => void;
}

/** The input of a chat. An archived session is read-only: in its place stands the way back out of the archive. */
export function Composer(props: ComposerProps) {
  return props.session?.archived ? <ArchivedBar session={props.session} /> : <ComposerInput {...props} />;
}

/** Memoized: the chat re-renders while text streams in, the composer has nothing to do with that. */
const ComposerInput = memo(function ComposerInput({ project, session, resumeClaudeSessionId, resumeAgent, prefill, onPrefillConsumed }: ComposerProps) {
  const slot = useChatSlot();
  const key = draftKey(project.id, session?.id ?? null, resumeClaudeSessionId, slot.pane);
  const text = useDrafts((s) => s.drafts[key]?.text ?? "");
  const setText = useCallback((t: string) => useDrafts.getState().setText(key, t), [key]);
  const frame = useRef<HTMLDivElement>(null);
  const attachments = useAttachments(key, { within: frame });
  const { files } = attachments;
  const options = useComposerOptions(project, session, key, resumeClaudeSessionId ? (resumeAgent ?? "claude") : null);
  const say = (text: string) => agentText(text, options.agent);
  const { send, sending: onItsWay } = useSendMessage({ project, session, draftKey: key, resumeClaudeSessionId, options, slot });
  /** a message waits for its pasted files; a second Enter must not send it twice */
  const [uploading, setUploading] = useState(false);
  const delivering = useRef(false);
  const sending = onItsWay || uploading;
  const deliver = async (message: string) => {
    if (delivering.current) return;
    delivering.current = true;
    setUploading(true);
    try {
      const ready = await attachments.settled();
      setUploading(false);
      if (ready) await send(message, ready);
    } finally {
      delivering.current = false;
      setUploading(false);
    }
  };
  const [cmdIndex, setCmdIndex] = useState(0);
  const ref = useRef<HTMLTextAreaElement>(null);
  const settings = useSettings();
  const enterToSend = settings.data?.enterToSend ?? true;

  const working = isWorking(session?.status);
  const waiting = session?.status === "waiting_approval";
  /** the leading program takes nothing until its turn is over */
  const blocked = working && !takesMessagesWhileWorking(options.agent);
  const refuseBlocked = () => toast.notify({ tone: "warning", title: say(t.chat.composer.blockedTitle), body: say(t.chat.composer.blockedBody) });

  const matches = useSlashCommands(project.id, text, options.agent);
  useEffect(() => setCmdIndex(0), [text]);
  /** a user or project command picked from the menu that is named like an info dialog; it goes to Claude */
  const [custom, setCustom] = useState<string | null>(null);
  const customTyped = custom !== null && text.trim().split(/\s/)[0]?.toLowerCase() === `/${custom.toLowerCase()}`;
  useEffect(() => {
    if (custom !== null && !customTyped) setCustom(null);
  }, [custom, customTyped]);
  const pickCommand = (c: Command) => {
    setText(`/${c.name} `);
    setCustom(c.custom ? c.name : null);
    ref.current?.focus();
  };

  /**
   * Templates: after "#" the list of all that match the word, otherwise a suggestion once the typed text
   * resembles one. Esc hides them until the text changes; after a template was taken no more suggestions
   * until the field is empty again.
   */
  const templates = useTemplates(project.id).data ?? NO_TEMPLATES;
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  if (applied && !text) setApplied(false);
  const explicitTemplates = TEMPLATE_PREFIX.test(text);
  const templateMatches = useMemo(() => {
    if (dismissedFor === text || matches.length) return NO_TEMPLATES;
    if (explicitTemplates) return findTemplates(text.slice(1), templates).slice(0, 8);
    if (applied || text.includes("\n")) return NO_TEMPLATES;
    return suggestTemplates(text, templates);
  }, [text, templates, dismissedFor, matches.length, explicitTemplates, applied]);
  const [templateIndex, setTemplateIndex] = useState(-1);
  useEffect(() => setTemplateIndex(explicitTemplates ? 0 : -1), [text, explicitTemplates]);
  const [filling, setFilling] = useState<PromptTemplate | null>(null);

  /**
   * Other projects: "@" and a few letters list them, the picked one stands in the text as "@Name". The
   * sidecar tells Claude where it lies. The cursor counts only for the text it was read with, so a text
   * set from elsewhere (a template, dictation) opens no list.
   */
  const targets = useMentionTargets(project.id);
  const [cursor, setCursor] = useState<{ at: number; text: string } | null>(null);
  const noteCursor = (el: HTMLTextAreaElement) => setCursor(el.selectionStart === el.selectionEnd ? { at: el.selectionStart, text: el.value } : null);
  const mentionAt = useMemo(() => (cursor && cursor.text === text && !matches.length && dismissedFor !== text ? mentionQueryAt(text, cursor.at) : null), [cursor, text, matches.length, dismissedFor]);
  const mentionMatches = useMemo(() => (mentionAt ? matchMentionTargets(mentionAt.query, targets.list) : []), [mentionAt, targets.list]);
  const mentionLoading = !!mentionAt && targets.loading;
  const [mentionIndex, setMentionIndex] = useState(0);
  useEffect(() => setMentionIndex(0), [text]);
  /** Other AI providers: named in plain words or with "@", colored like a project, their models offered right behind the name. */
  const plain = useDrafts((s) => s.drafts[key]?.plain ?? NO_PLAIN);
  const setPlain = (next: TextSpan[]) => {
    useDrafts.getState().setPlain(key, next);
    requestAnimationFrame(() => ref.current?.focus());
  };
  const named = useNamedProviders(text, options.agent, plain);
  const nameable = useNameableProviders(options.agent);
  const providerMatches = useMemo(() => (mentionAt ? nameable.filter((id) => AGENT_NAMES[id].toLowerCase().startsWith(mentionAt.query.toLowerCase()) && AGENT_NAMES[id].toLowerCase() !== mentionAt.query.toLowerCase()) : NO_PROVIDERS), [mentionAt, nameable]);
  const mentions = useMemo(() => mergeMentions(findProjectMentions(text, targets.list), named.mentions), [text, targets.list, named.mentions]);
  const modelAt = useMemo(() => (cursor && cursor.text === text && !matches.length && dismissedFor !== text ? modelQueryAt(text, cursor.at, named.mentions) : null), [cursor, text, matches.length, dismissedFor, named.mentions]);
  const modelMatches = modelAt ? matchModels(modelAt.query, named.models(modelAt.provider)) : NO_MODELS;
  const [modelIndex, setModelIndex] = useState(-1);
  useEffect(() => setModelIndex(-1), [text]);
  const placeCaret = (caret: number, next: string) =>
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(caret, caret);
      setCursor({ at: caret, text: next });
    });
  const pickMention = (p: ProjectWithStatus) => {
    if (!mentionAt || !cursor) return;
    const { text: next, caret } = insertMention(text, mentionAt.start, cursor.at, `${mentionText(p.name)} `);
    // A space that already follows is not doubled.
    const tidy = next.slice(0, caret) + next.slice(caret).replace(/^ /, "");
    setText(tidy);
    placeCaret(caret, tidy);
  };
  const pickProvider = (id: AgentId) => {
    if (!mentionAt || !cursor) return;
    const { text: next, caret } = insertMention(text, mentionAt.start, cursor.at, `@${AGENT_NAMES[id]}`);
    setText(next);
    placeCaret(caret, next);
  };
  const pickModel = (m: ProviderModel) => {
    if (!modelAt || !cursor) return;
    const next = `${text.slice(0, modelAt.start)} ${m.label} ${text.slice(cursor.at).replace(/^ /, "")}`;
    setText(next);
    placeCaret(modelAt.start + m.label.length + 2, next);
  };
  const setModel = (provider: AgentId, label: string | null) => {
    const next = withModel(text, named.mentions, provider, label);
    setText(next.text);
    placeCaret(next.caret, next.text);
  };
  const pickTemplate = (t: PromptTemplate) => {
    setApplied(true);
    if (templatePlaceholders(t.text).length) return setFilling(t);
    setText(t.text);
    ref.current?.focus();
  };

  /** Takes a text over into the field; what stands there was never sent and stays above it. */
  const addText = useCallback(
    (added: string) => {
      const cur = useDrafts.getState().drafts[key]?.text ?? "";
      setText(cur.trim() && cur.trim() !== added.trim() ? `${cur.trimEnd()}\n\n${added}` : added);
    },
    [key, setText],
  );

  useEffect(() => {
    if (prefill) {
      addText(prefill);
      onPrefillConsumed?.();
      ref.current?.focus();
    }
  }, [prefill, onPrefillConsumed, addText]);

  // Started from the composer of a new session: go on typing where the cursor was.
  useEffect(() => {
    const el = ref.current;
    if (!el || !takesFocus(key)) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [key]);

  /**
   * A textarea cannot color a single word. With "ultrathink" in the text its own letters turn transparent
   * and a copy behind it, laid out the same way, shows the text with the colored word.
   */
  const mirror = useRef<HTMLDivElement>(null);
  const marked = useMemo(() => (plain.length ? [...mentions, ...plain.filter((p) => p.end <= text.length && !mentions.some((m) => m.start < p.end && p.start < m.end)).map((p) => ({ ...p, plain: true as const }))].sort((a, b) => a.start - b.start) : mentions), [mentions, plain, text.length]);
  const decorated = hasUltrathink(text) || marked.length > 0;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 260) + "px";
    if (mirror.current) mirror.current.scrollTop = el.scrollTop;
  }, [text]);

  /**
   * Like Claude Code, the words appear in the field while they are spoken and get corrected in place.
   * Once the user types or moves the cursor meanwhile, the field is left alone until the end; the
   * finished text then replaces the live words where they stand.
   */
  const anchor = useRef<LiveAnchor | null>(null);
  /** what a hold took back: the field with the typed space, restored when the hold brings no text */
  const holdSpace = useRef<{ text: string; start: number; end: number; without: string } | null>(null);
  const draftText = useCallback(() => useDrafts.getState().drafts[key]?.text ?? "", [key]);
  const writeSpoken = useCallback(
    (spoken: string, focus: boolean) => {
      const a = anchor.current;
      if (!a) return;
      const { text: next, caret } = insertSpoken(a.before + a.after, a.before.length, a.before.length, spoken);
      a.written = next;
      a.segment = next.slice(a.before.length, next.length - a.after.length);
      a.caret = null;
      setText(next);
      requestAnimationFrame(() => {
        if (a.detached) return;
        if (focus) ref.current?.focus();
        if (document.activeElement !== ref.current) return;
        ref.current?.setSelectionRange(caret, caret);
        a.caret = caret;
      });
    },
    [setText],
  );
  const ownsField = useCallback(() => {
    const a = anchor.current;
    if (!a || a.detached) return false;
    if (a.written !== null && a.written !== draftText()) return false;
    const el = ref.current;
    // The cursor is no longer where the last update put it: the user works elsewhere in the text now.
    if (a.caret !== null && el && document.activeElement === el && (el.selectionStart !== a.caret || el.selectionEnd !== a.caret)) a.detached = true;
    return !a.detached;
  }, [draftText]);

  /** The finished text replaces the live words; without any, it goes where the cursor is. */
  const insertDictation = useCallback(
    (spoken: string) => {
      holdSpace.current = null;
      const a = anchor.current;
      if (a && ownsField()) {
        writeSpoken(spoken, true);
        anchor.current = null;
        return;
      }
      anchor.current = null;
      const el = ref.current;
      const cur = draftText();
      const at = a?.written != null ? findLive(a.written, a.before.length, a.segment, cur) : -1;
      const [from, to] = a && at >= 0 ? [at, at + a.segment.length] : el ? [el.selectionStart, el.selectionEnd] : [cur.length, cur.length];
      const { text: next, caret } = insertSpoken(cur, from, to, spoken);
      setText(next);
      requestAnimationFrame(() => {
        ref.current?.focus();
        ref.current?.setSelectionRange(caret, caret);
      });
    },
    [draftText, ownsField, setText, writeSpoken],
  );
  // Project words help the recognition with names it would otherwise spell like everyday words.
  const keyterms = useMemo(() => [...DICTATION_TERMS, project.name, ...project.technologies], [project.name, project.technologies]);
  const dictation = useDictation(insertDictation, keyterms);
  /** Dictation switched on (Ctrl+Space or the microphone): runs until Enter sends, Ctrl+Space stops or Esc discards. */
  const [toggled, setToggled] = useState(false);
  /** Enter ended a switched-on dictation: the message goes out once the text has landed. */
  const [sendAfter, setSendAfter] = useState(false);

  const lastState = useRef(dictation.state);
  useEffect(() => {
    const was = lastState.current;
    lastState.current = dictation.state;
    if (dictation.state === "idle") {
      if (was !== "idle") setToggled(false);
      // Ended without a result (discarded or nothing recognized): the live words go again.
      const a = anchor.current;
      anchor.current = null;
      if (a?.written != null) {
        const cur = draftText();
        const at = findLive(a.written, a.before.length, a.segment, cur);
        if (at >= 0) setText(cur.slice(0, at) + cur.slice(at + a.segment.length));
      }
      // A hold that brought no text gives back the space it took.
      const h = holdSpace.current;
      holdSpace.current = null;
      if (h && was !== "idle" && draftText() === h.without) {
        setText(h.text);
        requestAnimationFrame(() => ref.current?.setSelectionRange(h.start, h.end));
      }
      return;
    }
    if (!dictation.live) return;
    if (!anchor.current) {
      const el = ref.current;
      const cur = draftText();
      anchor.current = { before: cur.slice(0, el ? el.selectionStart : cur.length), after: cur.slice(el ? el.selectionEnd : cur.length), written: null, segment: "", caret: null, detached: false };
    }
    if (ownsField()) writeSpoken(dictation.live, false);
  }, [dictation.live, dictation.state, draftText, ownsField, setText, writeSpoken]);
  const toggleDictation = () => {
    if (dictation.state === "recording" || dictation.state === "starting") return void dictation.stop();
    if (dictation.state !== "idle") return;
    setToggled(true);
    void dictation.start();
  };
  const sendDictation = () => {
    setSendAfter(true);
    if (dictation.state === "recording" || dictation.state === "starting") void dictation.stop();
  };
  const discardDictation = () => {
    holding.current = false;
    setHeld(false);
    setSendAfter(false);
    dictation.cancel();
  };

  /**
   * Hold space to dictate, like Claude Code: the first press types a space as usual. Held for
   * HOLD_MS with no other key in between, it is a hold: the space is taken back and the recording
   * runs until the key comes up. Waiting for the key repeat instead costs half a second or more.
   */
  const spaceDown = useRef<{ text: string; start: number; end: number } | null>(null);
  const holdTimer = useRef<number | undefined>(undefined);
  const holding = useRef(false);
  const [held, setHeld] = useState(false);
  const cancelHoldTimer = () => {
    window.clearTimeout(holdTimer.current);
    holdTimer.current = undefined;
  };
  const releaseHold = () => {
    cancelHoldTimer();
    spaceDown.current = null;
    if (!holding.current) return;
    holding.current = false;
    setHeld(false);
    void dictation.stop();
  };
  const beginHold = () => {
    cancelHoldTimer();
    const before = spaceDown.current;
    if (!before || holding.current) return;
    const el = ref.current;
    const typed = draftText();
    holdSpace.current = { text: typed, start: el?.selectionStart ?? typed.length, end: el?.selectionEnd ?? typed.length, without: before.text };
    setText(before.text);
    requestAnimationFrame(() => ref.current?.setSelectionRange(before.start, before.end));
    holding.current = true;
    setHeld(true);
    setToggled(false);
    void dictation.start();
  };
  const onSpaceDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!e.repeat) {
      cancelHoldTimer();
      spaceDown.current = dictation.state === "idle" ? { text, start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd } : null;
      if (spaceDown.current) {
        dictation.prewarm();
        holdTimer.current = window.setTimeout(beginHold, HOLD_MS);
      }
      return;
    }
    if (holding.current) return e.preventDefault();
    if (!spaceDown.current || dictation.state !== "idle") return;
    e.preventDefault();
    beginHold();
  };
  useEffect(() => () => window.clearTimeout(holdTimer.current), []);

  const [info, setInfo] = useState<InfoCommand | null>(null);
  const openInfo = (cmd: InfoCommand) => {
    setText("");
    setInfo(cmd);
  };

  const clearTyped = isClearCommand(text);
  const typedInfo = infoCommand(text, customTyped ? custom : null);
  // "/btw <question>": answered beside the conversation, also while Claude works or waits for an answer.
  const sideTyped = sideQuestionText(text);
  const side = useSideQuestion(session?.id ?? null);
  const localTyped = clearTyped || !!typedInfo || sideTyped !== null;
  // The field still holds live words or waits for the finished text; sent now, the rest would land in an empty draft.
  const dictating = dictation.state !== "idle";
  const mentionOpen = !dictating && (mentionMatches.length > 0 || providerMatches.length > 0 || mentionLoading);
  const modelOpen = !dictating && !mentionOpen && modelMatches.length > 0;
  const shownTemplates = dictating || filling || mentionOpen || modelOpen ? NO_TEMPLATES : templateMatches;
  /** counts sends; the arrow animation restarts with each */
  const [sentTick, setSentTick] = useState(0);
  /** Ctrl+R: earlier messages of this project containing what is typed, like the search in the terminal */
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyIndex, setHistoryIndex] = useState(0);
  const historyMatches = historyOpen ? searchComposerHistory(project.id, text) : [];
  const pickHistory = (entry: string) => {
    setHistoryOpen(false);
    setHistoryIndex(0);
    recall.current = null;
    setText(entry);
  };
  useEffect(() => {
    const open = () => {
      if (slot.pane) return;
      setHistoryIndex(0);
      setHistoryOpen(true);
      ref.current?.focus();
    };
    window.addEventListener(COMPOSER_HISTORY_EVENT, open);
    return () => window.removeEventListener(COMPOSER_HISTORY_EVENT, open);
  }, [slot.pane]);
  /** position in the sent messages while stepping through them with the arrow keys; `typed` comes back at the end */
  const recall = useRef<{ index: number; typed: string } | null>(null);
  const submit = () => {
    if (dictating) return;
    if (typedInfo) return openInfo(typedInfo);
    if (sideTyped !== null) {
      if (!sideTyped) return;
      rememberSent(project.id, text);
      side.ask(sideTyped);
      setText("");
      return;
    }
    if ((waiting && !clearTyped) || sending || delivering.current) return;
    if (blocked && !clearTyped) return refuseBlocked();
    setSentTick((n) => n + 1);
    rememberSent(project.id, text);
    recall.current = null;
    void deliver(text);
  };
  const stop = () => {
    if (session) void stopSession(session.id);
  };
  // The dictated text is in the field once the state is back to idle: now it goes out.
  const submitNow = useRef(submit);
  useEffect(() => {
    submitNow.current = submit;
  });
  useEffect(() => {
    if (!sendAfter || dictation.state !== "idle") return;
    setSendAfter(false);
    if (text.trim() || files.length) submitNow.current();
  }, [sendAfter, dictation.state, text, files.length]);
  // Command palette: "Diktieren" switches dictation in this composer.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onToggle = () => toggleDictation();
    el.addEventListener(DICTATION_TOGGLE_EVENT, onToggle);
    return () => el.removeEventListener(DICTATION_TOGGLE_EVENT, onToggle);
  });
  // Command palette and the menu of a project: a mention (or a bare "@" that opens the list) at the cursor.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onInsert = (e: Event) => {
      const { text: next, caret } = insertMention(draftText(), el.selectionStart, el.selectionEnd, (e as CustomEvent<string>).detail);
      setText(next);
      placeCaret(caret, next);
    };
    el.addEventListener(MENTION_INSERT_EVENT, onInsert);
    return () => el.removeEventListener(MENTION_INSERT_EVENT, onInsert);
  });

  const choice = useModelChoice(session, options, !!resumeClaudeSessionId);

  // Claude Code's guess at the next message: shown in place of the placeholder while the field is empty.
  const suggestion = !text && !dictating && session?.status === "idle" ? (session.suggestion ?? null) : null;
  const takeSuggestion = () => {
    if (!suggestion) return;
    setText(suggestion);
    requestAnimationFrame(() => ref.current?.focus());
  };

  const placeholder = suggestion
    ? suggestion
    : dictation.state === "recording" || dictation.state === "starting"
    ? held
      ? t.chat.composer.placeholder.speakHeld
      : t.chat.composer.placeholder.speakToggle
    : dictation.state === "transcribing"
      ? t.chat.composer.placeholder.transcribing
      : waiting
    ? t.chat.composer.placeholder.answerFirst
    : working
      ? say(blocked ? t.chat.composer.placeholder.workingBlocked : t.chat.composer.placeholder.working)
      : session && !session.live
        ? t.chat.composer.placeholder.resume
        : say(t.chat.composer.placeholder.idle);

  return (
    // A container of its own: the bottom row drops what is not needed by the composer's width (split view, side panel), not the window's.
    <div ref={frame} className="@container/composer relative w-full shrink-0 px-6 pb-5 pt-2">
      {historyOpen && <ComposerHistoryMenu matches={historyMatches} index={historyIndex} onPick={pickHistory} />}
      <SlashCommandMenu matches={matches} index={cmdIndex} onPick={pickCommand} />
      {mentionOpen && <ProjectMentionMenu providers={providerMatches} matches={mentionMatches} loading={mentionLoading} index={mentionIndex} onProvider={pickProvider} onPick={pickMention} />}
      {modelOpen && modelAt && <ModelSuggestions provider={modelAt.provider} models={modelMatches} index={modelIndex} onPick={pickModel} />}
      <TemplateSuggestions templates={shownTemplates} index={templateIndex} explicit={explicitTemplates} onPick={pickTemplate} />
      {filling && (
        <TemplateFillDialog
          open
          onOpenChange={(o) => !o && setFilling(null)}
          projectId={project.id}
          template={filling}
          canSend={!waiting && !dictating && !sending && !blocked}
          onSubmit={(filled, o) => {
            setText(filled);
            if (o.send) void deliver(filled);
            else requestAnimationFrame(() => ref.current?.focus());
          }}
        />
      )}
      <InfoCommandDialog command={info} project={project} session={session} agent={options.agent} onClose={() => setInfo(null)} />
      {session && <LongSessionHint session={session} draftKey={key} disabled={waiting || sending} />}
      {side.side && (
        <SideAnswerCard
          side={side.side}
          onClose={side.close}
          onTake={(answer) => {
            addText(answer);
            requestAnimationFrame(() => ref.current?.focus());
          }}
        />
      )}
      {(toggled || sendAfter) && !held && (
        <DictationToggleBar state={dictation.state} seconds={dictation.seconds} sending={sendAfter} onSend={sendDictation} onStop={() => void dictation.stop()} onDiscard={discardDictation} />
      )}
      <div
        className={cn(
          "relative rounded-2xl border bg-surface shadow-lg shadow-black/20 transition-[border-color,background-color,transform] duration-150 ease-snappy",
          attachments.dragging
            ? "scale-[1.01] border-accent bg-accent-soft"
            : dictation.state === "starting" || dictation.state === "recording"
              ? "dictation-ring"
              : working
                ? "border-accent/40"
                : "border-border focus-within:border-accent",
        )}
      >
        {attachments.dragging && (
          <div className="pointer-events-none absolute inset-0 z-10 flex animate-fade-in items-center justify-center rounded-xl text-body text-accent">{t.chat.composer.dropFiles}</div>
        )}
        <AttachmentList files={files} preparing={attachments.preparing} onRemove={attachments.remove} />
        {dictation.state !== "idle" && dictation.live && (
          <div className="animate-fade-in line-b px-5 py-2.5 text-ui text-muted" aria-live="polite">
            {dictation.live}
          </div>
        )}
        <div className="relative">
        {decorated && (
          <div ref={mirror} aria-hidden className="pointer-events-none absolute inset-0 overflow-y-auto whitespace-pre-wrap break-words px-5 pt-4 text-ui text-fg">
            {withMentions(text, marked, (label, m) => ("provider" in m ? providerMark(label, m) : "projectId" in m ? composerMention(label) : plainMark(label, m)))}
            {"​"}
          </div>
        )}
        <textarea
          id={composerInputId(slot)}
          data-composer
          ref={ref}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            noteCursor(e.target);
          }}
          onSelect={(e) => noteCursor(e.currentTarget)}
          onContextMenu={(e) => addContextItems(e, nameMenu(e, mirror.current, text, named.mentions, plain, setPlain))}
          onScroll={(e) => {
            if (mirror.current) mirror.current.scrollTop = e.currentTarget.scrollTop;
          }}
          onPaste={(e) => {
            const pasted = Array.from(e.clipboardData.files);
            if (pasted.length) {
              e.preventDefault();
              void attachments.addBlobs(pasted);
            }
          }}
          placeholder={placeholder}
          aria-label={say(t.chat.composer.messageLabel)}
          rows={2}
          className={cn("peer relative block max-h-65 w-full resize-none bg-transparent px-5 pt-4 text-ui placeholder:text-subtle focus:outline-none focus-visible:outline-none", decorated ? "text-transparent caret-fg" : "text-fg")}
          onKeyUp={(e) => {
            if (e.key !== " ") return;
            if (holding.current) e.preventDefault();
            releaseHold();
          }}
          onFocus={() => dictation.prewarm()}
          // Focus gone while holding: the key-up never arrives here, so the recording ends now.
          onBlur={releaseHold}
          onKeyDown={(e) => {
            // Ctrl+Space switches dictation on until Enter sends (or off again); holding space stays as it is.
            if (e.key === " " && e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (!holding.current && !e.repeat) toggleDictation();
              return;
            }
            if (e.key === " " && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && !e.nativeEvent.isComposing) return onSpaceDown(e);
            // Another key while space is down: fast typing, not a hold.
            if (!holding.current && spaceDown.current) {
              cancelHoldTimer();
              spaceDown.current = null;
            }
            if (e.key === "Escape" && (dictation.state === "recording" || dictation.state === "starting")) {
              e.preventDefault();
              discardDictation();
              return;
            }
            if (toggled && !held && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && dictation.state !== "idle") {
              e.preventDefault();
              sendDictation();
              return;
            }
            if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "r" && !dictating) {
              // Also stops the webview from reloading the page. Pressed again it walks on, as in the terminal.
              e.preventDefault();
              if (historyOpen && historyMatches.length) setHistoryIndex((i) => (i + 1) % historyMatches.length);
              else setHistoryOpen(true);
              return;
            }
            if (historyOpen) {
              if (e.key === "Escape") {
                e.preventDefault();
                setHistoryOpen(false);
                return;
              }
              if (historyMatches.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
                e.preventDefault();
                const n = historyMatches.length;
                setHistoryIndex((i) => (e.key === "ArrowDown" ? (i + 1) % n : (i + n - 1) % n));
                return;
              }
              if (historyMatches.length && (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing))) {
                e.preventDefault();
                pickHistory(historyMatches[Math.min(historyIndex, historyMatches.length - 1)]!);
                return;
              }
            }
            if (mentionOpen) {
              const n = providerMatches.length + mentionMatches.length;
              if (n && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
                e.preventDefault();
                setMentionIndex((i) => (e.key === "ArrowDown" ? (i + 1) % n : (i + n - 1) % n));
                return;
              }
              if (n && ((e.key === "Tab" && !e.shiftKey) || (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing))) {
                e.preventDefault();
                const at = Math.min(mentionIndex, n - 1);
                const provider = providerMatches[at];
                if (provider) pickProvider(provider);
                else pickMention(mentionMatches[at - providerMatches.length]!);
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                setDismissedFor(text);
                return;
              }
            }
            // Models of the provider just named, with the same keys as the suggested templates below.
            if (modelOpen) {
              const n = modelMatches.length;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setModelIndex((i) => (e.key === "ArrowDown" ? (i + 1) % n : i <= 0 ? n - 1 : i - 1));
                return;
              }
              if ((e.key === "Tab" && !e.shiftKey) || (e.key === "Enter" && !e.shiftKey && modelIndex >= 0 && !e.nativeEvent.isComposing)) {
                e.preventDefault();
                pickModel(modelMatches[Math.max(0, modelIndex)]!);
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                setDismissedFor(text);
                return;
              }
            }
            // Suggested templates: Tab takes the chosen (or first) one, the arrows choose, Enter takes one
            // only once chosen; otherwise Enter sends what was typed, as without a suggestion.
            if (shownTemplates.length) {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const n = shownTemplates.length;
                setTemplateIndex((i) => (e.key === "ArrowDown" ? (i + 1) % n : i <= 0 ? n - 1 : i - 1));
                return;
              }
              if ((e.key === "Tab" && !e.shiftKey) || (e.key === "Enter" && !e.shiftKey && templateIndex >= 0 && !e.nativeEvent.isComposing)) {
                e.preventDefault();
                pickTemplate(shownTemplates[Math.max(0, templateIndex)]!);
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                setDismissedFor(text);
                return;
              }
            }
            if (matches.length) {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setCmdIndex((i) => (i + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
                return;
              }
              if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) {
                e.preventDefault();
                const picked = matches[cmdIndex]!;
                // Like the terminal: Enter on /clear or /usage runs it right away, Tab only completes.
                const info = !picked.custom && INFO_COMMANDS.find((c) => c.name === picked.name);
                if (e.key === "Enter" && info) openInfo(info);
                else if (e.key === "Enter" && CLEAR_COMMANDS.includes(picked.name) && !dictating) void send(`/${picked.name}`, []);
                else pickCommand(picked);
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                setText("");
                return;
              }
            }
            if (suggestion && e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
              e.preventDefault();
              takeSuggestion();
              return;
            }
            if (e.key === "Escape" && working) {
              e.preventDefault();
              stop();
              return;
            }
            // Like the terminal: up brings back what was sent. Only from an empty field or while stepping,
            // so moving the cursor in a text with several lines stays as it is.
            if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey && !dictating) {
              const stepping = recall.current;
              if (stepping && stepping.index >= 0 && text !== composerHistory(project.id)[stepping.index]) recall.current = null;
              else if (stepping || (e.key === "ArrowUp" && !text)) {
                const list = composerHistory(project.id);
                const index = (stepping?.index ?? -1) + (e.key === "ArrowUp" ? 1 : -1);
                if (index < list.length) {
                  e.preventDefault();
                  if (index < 0) {
                    setText(stepping?.typed ?? "");
                    recall.current = null;
                  } else {
                    recall.current = { index, typed: stepping?.typed ?? text };
                    setText(list[index]!);
                  }
                  return;
                }
              }
            }
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            const isSubmit = enterToSend ? !e.shiftKey && !e.ctrlKey : e.ctrlKey || e.metaKey;
            if (isSubmit) {
              e.preventDefault();
              submit();
            }
          }}
        />
        {/* The shortcuts in the empty second line while the field has focus; absolute, so nothing moves. */}
        {!text && placeholder === say(t.chat.composer.placeholder.idle) && (
          <div aria-hidden className="pointer-events-none absolute left-5 right-5 top-[39px] flex items-center gap-3 overflow-hidden whitespace-nowrap text-caption text-subtle opacity-0 transition-opacity duration-150 peer-focus:opacity-100">
            <span>
              <Kbd>/</Kbd> {t.chat.composer.hints.commands}
            </span>
            <span>
              <Kbd>#</Kbd> {t.chat.composer.hints.templates}
            </span>
            <span>
              <Kbd>@</Kbd> {t.chat.composer.hints.projects}
            </span>
            <span className="truncate">{t.chat.composer.hints.files}</span>
          </div>
        )}
        {suggestion && (
          <Tooltip content={t.chat.composer.suggestionTooltip}>
            <button
              type="button"
              onClick={takeSuggestion}
              aria-label={t.chat.composer.takeSuggestion}
              className="absolute bottom-0 right-4 flex animate-fade-in items-center gap-1.5 rounded-md px-1.5 py-0.5 text-small text-subtle transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
            >
              <Kbd>Tab</Kbd>
              {t.chat.composer.takeSuggestionShort}
            </button>
          </Tooltip>
        )}
        </div>
        <ProviderChoiceBar named={named} onModel={setModel} onOnlyWord={(names) => setPlain(withPlain(plain, names))} />
        <div className="flex items-center gap-2 px-4 pb-3.5 pt-2">
          <Tooltip content={t.chat.composer.attachTooltip}>
            <Button size="icon-sm" variant="ghost" onClick={() => void attachments.pick()} aria-label={t.chat.composer.attach} disabled={attachments.full}>
              <Paperclip className="h-3.5 w-3.5" />
            </Button>
          </Tooltip>
          {Object.values(settings.data?.providers ?? {}).some((p) => p.enabled) && (
            <Tooltip content={t.providers.image.composer}>
              <Button size="icon-sm" variant="ghost" onClick={() => useImageDialog.getState().show({ projectId: project.id, draftKey: key })} aria-label={t.providers.image.composer}>
                <ImagePlus className="h-3.5 w-3.5" />
              </Button>
            </Tooltip>
          )}
          <DictationButton state={dictation.state} seconds={dictation.seconds} onToggle={toggleDictation} onPrepare={dictation.prewarm} />
          <Tooltip content={options.isPlan ? say(t.chat.composer.planOn) : t.chat.composer.planOff}>
            <Button
              size="sm"
              variant={options.isPlan ? "secondary" : "outline"}
              onClick={() => void options.togglePlan()}
              aria-pressed={options.isPlan}
              aria-label={t.chat.composer.plan}
              className={cn("h-8 shrink-0 px-2.5 @2xl/composer:px-3", options.isPlan && "border-accent/40 text-accent")}
            >
              <ListTodo className="h-3.5 w-3.5" />
              <span className="hidden @2xl/composer:inline">{t.chat.composer.plan}</span>
            </Button>
          </Tooltip>

          {/* The displays give way first: still too narrow after the breakpoints, they are cut off here instead of pushing send and stop out of the window. */}
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2 overflow-hidden">
            <RateLimitBadge autoContinueAt={session?.autoContinueAt ?? null} />
            {session && (
              <div className="hidden shrink-0 @xl/composer:flex">
                <SessionUsageMeter sessionId={session.id} title={session.title} />
              </div>
            )}
            {session?.context && session.context.percentage >= CONTEXT_SHOWN_FROM && <ContextMeter usage={session.context} onCompact={() => void compactSession(session.id)} disabled={working || waiting || sending} />}
          </div>
          {showKeyHints() && (
            <span className="hidden shrink-0 whitespace-nowrap text-caption text-subtle @5xl/composer:inline">
              {enterToSend ? (
                <>
                  <Kbd>Enter</Kbd> {t.chat.composer.send} · <Kbd>{t.chat.composer.shiftEnter}</Kbd> {t.chat.composer.newline}
                </>
              ) : (
                <>
                  <Kbd>{t.chat.composer.ctrlEnter}</Kbd> {t.chat.composer.send}
                </>
              )}
            </span>
          )}
          <ModelMenu
            agent={choice.agent}
            others={choice.others}
            onAgent={options.changeAgent}
            onOpen={choice.onOpen}
            label={choice.label}
            models={choice.models}
            model={choice.model}
            onModel={(v) => void options.changeModel(v)}
            effortLevels={choice.efforts}
            effort={options.effort}
            onEffort={(v) => void options.changeEffort(v)}
            disabled={working}
            fastSession={session && (choice.supportsFast || session.fastMode) ? session : null}
            onFast={options.changeFastMode}
          />
          {working && (
            <Button
              size="sm"
              variant="outline"
              className="h-8 shrink-0 gap-1.5 border-accent/40 bg-accent-soft px-2.5 text-accent hover:border-accent/60 hover:bg-accent/20"
              onClick={stop}
              aria-label={t.chat.composer.stop}
              title={t.chat.composer.stop}
              disabled={session?.status === "stopping"}
            >
              <Square className="h-3 w-3 fill-current" />
              <span className="hidden @2xl/composer:inline">{t.chat.composer.stopShort}</span>
            </Button>
          )}
          {(!working || text.trim() || files.length > 0) && (
            <Button
              size="icon"
              variant="primary"
              // Disabled it turns grey instead of a faded orange; the glow echoes the logo's rim.
              className="h-8 w-8 shrink-0 shadow-[0_0_12px_-2px_var(--color-accent)] disabled:bg-surface-3 disabled:text-subtle disabled:opacity-100 disabled:shadow-none aria-disabled:bg-surface-3 aria-disabled:text-subtle aria-disabled:shadow-none"
              onClick={submit}
              // The message shows in the chat at once ("wird gesendet"), so no spinner here: the arrow flies off.
              disabled={(!text.trim() && !files.length) || (waiting && !localTyped) || sending || dictating}
              // Not disabled: a click says why nothing goes out.
              aria-disabled={(blocked && !localTyped) || undefined}
              aria-label={working && !blocked ? t.chat.composer.sendBetween : t.chat.composer.sendLabel}
              title={blocked && !localTyped ? say(t.chat.composer.blockedBody) : working && !blocked ? t.chat.composer.sendBetweenTitle : undefined}
            >
              <ArrowUp key={sentTick} className={cn("h-4 w-4", sentTick > 0 && "animate-send")} />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
});
