import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MAX_PROMPT_CHARS, providerDefaults, shiftSpans, withoutImageMarks, type AgentId, type PermissionMode, type Project, type Session } from "@forge/protocol";
import { call, keys, queryClient, useSettings } from "@/lib/queries";
import { agentOf, defaultAgent } from "@/lib/agents";
import { uploadFile } from "@/lib/attachments";
import { errorMessage } from "@/lib/rpc";
import { toast } from "@/stores/toast";
import { uiSound } from "@/lib/ui-sounds";
import { NO_OPTIONS, NO_PLAIN, useDrafts, type PendingFile } from "@/stores/drafts";
import { usePendingMessages } from "@/stores/pending-messages";
import { useSessionEvents } from "@/stores/session-events";
import { switchAgent } from "./session-agent";
import { isClearCommand } from "./SlashCommandMenu";
import { composerFocused, focusComposer, handFocusTo, MAIN_SLOT, type ChatSlot } from "./chat-slot";
import { t } from "@/i18n";

export const PROFILE_MODE: Record<Project["profile"], PermissionMode> = { safe: "default", balanced: "acceptEdits", auto: "auto", autonomous: "bypassPermissions" };

/**
 * Model, effort and plan mode for the composer. A running session changes them over RPC; for a session
 * that has not started yet they are kept in the draft of the project, so they do not leak to another one.
 */
export function useComposerOptions(project: Project, session: Session | null, draftKey: string, resumed: AgentId | null = null) {
  const settings = useSettings();
  const qc = useQueryClient();
  const options = useDrafts((s) => s.drafts[draftKey]?.options ?? NO_OPTIONS);
  const planOnly = options.planOnly ?? project.tags.includes("plan-first");
  // A conversation from the terminal stays with the program it was held in.
  const agent: AgentId = session ? agentOf(session) : (resumed ?? (options.agent ?? defaultAgent(settings.data)));
  const own = agent === "claude" ? { model: project.defaultModel ?? settings.data?.defaultModel, effort: project.defaultEffort ?? settings.data?.defaultEffort } : settings.data && providerDefaults(agent, project, settings.data.providers);
  /** What a new session starts with. null is a choice too (the program's own), only undefined falls back to the defaults. */
  const start = {
    model: options.model === undefined ? (own?.model ?? undefined) : options.model,
    effort: options.effort === undefined ? (own?.effort ?? undefined) : options.effort,
  };
  /** Changes on their way to the session. Until it took them its events still carry the old values, which must not show again. */
  const [pending, setPending] = useState<{ sessionId: string; n: number; patch: Partial<Session> } | null>(null);
  const changes = useRef(0);
  const shown = session && pending?.sessionId === session.id ? { ...session, ...pending.patch } : session;
  const model = shown ? shown.model : (start.model ?? null);
  const effort = shown ? shown.effort : (start.effort ?? null);
  const isPlan = shown ? shown.permissionMode === "plan" : planOnly;

  /** Shows the change right away (`optimistic`), sends it, and goes back if the session refused it. */
  const update = async (optimistic: Partial<Session>, run: () => Promise<Session>, errorTitle: string) => {
    const sessionId = session!.id;
    const key = keys.session(sessionId);
    const before = qc.getQueryData<Session>(key);
    const n = ++changes.current;
    setPending((p) => ({ sessionId, n, patch: { ...(p?.sessionId === sessionId ? p.patch : {}), ...optimistic } }));
    if (before) qc.setQueryData(key, { ...before, ...optimistic });
    try {
      const s = await run();
      // An answer to an earlier change knows nothing of the later one.
      if (n === changes.current) qc.setQueryData(keys.session(s.id), s);
    } catch (e) {
      if (before && n === changes.current) qc.setQueryData(key, before);
      toast.error(errorTitle, errorMessage(e));
    } finally {
      setPending((p) => (p?.n === n ? null : p));
    }
  };

  const changeModel = async (next: string | null) => {
    if (!session) return useDrafts.getState().setOptions(draftKey, { model: next });
    if (next) await update({ model: next }, () => call("sessions.setModel", { sessionId: session.id, model: next }), t.chat.send.modelNotChanged);
  };

  /** Model and effort of one program mean nothing to another, so they start from its defaults. */
  const changeAgent = (next: AgentId, nextModel: string | null) => (session ? void switchAgent(session.id, next, nextModel) : useDrafts.getState().setOptions(draftKey, { agent: next, model: nextModel ?? undefined, effort: undefined }));

  const changeEffort = async (next: string | null) => {
    if (!session) return useDrafts.getState().setOptions(draftKey, { effort: next });
    await update({ effort: next }, () => call("sessions.setEffort", { sessionId: session.id, effort: next }), t.chat.send.effortNotChanged);
  };

  const changeFastMode = async (on: boolean) => {
    if (!session) return;
    await update({ fastMode: on || undefined }, () => call("sessions.setFastMode", { sessionId: session.id, on }), t.chat.send.fastNotChanged);
  };

  const togglePlan = async () => {
    if (!session) return useDrafts.getState().setOptions(draftKey, { planOnly: !planOnly });
    const mode: PermissionMode = isPlan ? PROFILE_MODE[session.profile] : "plan";
    await update({ permissionMode: mode }, () => call("sessions.setPermissionMode", { sessionId: session.id, mode }), t.chat.send.modeNotChanged);
  };

  return { agent, model, effort, start, planOnly, isPlan, changeAgent, changeModel, changeEffort, changeFastMode, togglePlan };
}

/** Starts a session or sends into the running one; afterwards drops only what was sent from the draft. */
export function useSendMessage({
  project,
  session,
  draftKey,
  resumeClaudeSessionId,
  options,
  slot = MAIN_SLOT,
}: {
  project: Project;
  session: Session | null;
  draftKey: string;
  resumeClaudeSessionId?: string;
  options: { agent: AgentId; start: { model?: string | null; effort?: string | null }; planOnly: boolean };
  /** the chat the composer sits in; a started session opens there */
  slot?: ChatSlot;
}) {
  const qc = useQueryClient();
  const [sending, setSending] = useState(false);

  const send = async (text: string, files: PendingFile[]): Promise<boolean> => {
    if (isClearCommand(text)) {
      clearConversation(project.id, session, draftKey, slot);
      return true;
    }
    // Marks alone say no more than the images themselves.
    let prompt = files.length && !withoutImageMarks(text) ? t.chat.send.seeAttachment : text.trim();
    if (!prompt || sending) return false;
    // Names the user took out, where they stand in what is sent (without the spaces around it).
    const draft = useDrafts.getState().drafts[draftKey];
    const kept = draft?.plain?.length ? shiftSpans(draft.text, text, draft.plain) : NO_PLAIN;
    let plain = shiftSpans(text, prompt, kept, true);
    setSending(true);
    const attachments = files.map((f) => f.attachment);
    if (prompt.length > MAX_PROMPT_CHARS) {
      // Beyond what one protocol line takes: the text goes as a file, Claude reads it from there.
      try {
        attachments.push({ kind: "path", path: await uploadFile(new Blob([prompt], { type: "text/plain" }), t.chat.send.longMessageFile) });
        prompt = t.chat.send.longMessagePrompt(t.chat.send.longMessageFile);
        plain = [];
      } catch (e) {
        setSending(false);
        toast.error(t.chat.task.messageNotSent, errorMessage(e));
        return false;
      }
    }
    // Shown in the chat at once and the composer empties; the real message replaces it when it arrives.
    // Slash commands are not echoed as messages, so they get no placeholder.
    const pendingKey = session?.id ?? draftKey;
    uiSound("send");
    const pendingId = prompt.startsWith("/")
      ? null
      : usePendingMessages.getState().add(pendingKey, {
          text: prompt,
          files: files.map((f) => f.name),
          afterSeq: session ? (useSessionEvents.getState().buffers[session.id]?.lastSeq ?? 0) : 0,
        });
    if ((useDrafts.getState().drafts[draftKey]?.text ?? "") === text) useDrafts.getState().setText(draftKey, "");
    let sessionId = session?.id ?? null;
    try {
      if (!session) {
        const s = await call("sessions.start", { projectId: project.id, prompt, agent: options.agent, ...options.start, planOnly: options.planOnly, resumeClaudeSessionId, attachments, ...(plain.length ? { plain } : {}) });
        qc.setQueryData(keys.session(s.id), s);
        void qc.invalidateQueries({ queryKey: keys.sessions(project.id) });
        // The next new session starts from the project defaults again.
        useDrafts.getState().setOptions(draftKey, { planOnly: undefined, agent: undefined, model: undefined, effort: undefined });
        usePendingMessages.getState().move(draftKey, s.id);
        sessionId = s.id;
        // The session's chat has a composer of its own: what was typed or attached meanwhile goes along, and so does the cursor.
        const sent = new Set(files.map((f) => f.id));
        // Without the sent images the marks in the text count anew; that has to happen while both still belong together.
        useDrafts.getState().updateFiles(draftKey, (cur) => cur.filter((f) => !sent.has(f.id)));
        const rest = useDrafts.getState().drafts[draftKey];
        if (rest?.text) {
          useDrafts.getState().setText(s.id, rest.text);
          useDrafts.getState().setPlain(s.id, rest.plain ?? NO_PLAIN);
          useDrafts.getState().setText(draftKey, "");
        }
        if (rest?.files.length) {
          useDrafts.getState().updateFiles(s.id, () => rest.files);
          useDrafts.getState().updateFiles(draftKey, () => []);
        }
        if (composerFocused(slot)) handFocusTo(s.id);
        slot.select(project.id, s.id);
      } else {
        const s = await call("sessions.send", { sessionId: session.id, text: prompt, attachments, ...(plain.length ? { plain } : {}) });
        qc.setQueryData(keys.session(s.id), s);
      }
      if (pendingId !== null) settleDelivered(sessionId, pendingId);
      // Only drop what was sent: with sending allowed mid-turn the user may already be typing the next message.
      const sentIds = new Set(files.map((f) => f.id));
      files.forEach((f) => f.preview && URL.revokeObjectURL(f.preview));
      useDrafts.getState().updateFiles(draftKey, (cur) => cur.filter((f) => !sentIds.has(f.id)));
      return true;
    } catch (e) {
      if (pendingId !== null) usePendingMessages.getState().remove(pendingKey, pendingId);
      // The text comes back, unless the user started typing something new meanwhile.
      if (!(useDrafts.getState().drafts[draftKey]?.text ?? "")) {
        useDrafts.getState().setText(draftKey, text);
        useDrafts.getState().setPlain(draftKey, kept);
      }
      toast.error(t.chat.task.messageNotSent, errorMessage(e));
      return false;
    } finally {
      setSending(false);
    }
  };

  return { send, sending };
}

/**
 * The sidecar recorded the message before the call returned. The placeholder goes when that event is in the
 * buffer, also if its text differs from what was typed (a very long message arrives shortened).
 */
function settleDelivered(sessionId: string | null, pendingId: number) {
  if (!sessionId) return;
  const pending = usePendingMessages.getState();
  pending.delivered(sessionId, pendingId);
  pending.settle(sessionId, useSessionEvents.getState().buffers[sessionId]?.events ?? []);
}

/**
 * /clear like in the terminal: the chat starts over as a new, empty session. The previous session stays in
 * the list and can be continued; an idle Claude process is ended, a working one keeps running.
 */
export function clearConversation(projectId: string, session: Session | null, draftKey: string, slot: ChatSlot = MAIN_SLOT) {
  useDrafts.getState().setText(draftKey, "");
  slot.select(projectId, null);
  // The new chat mounts a fresh composer, so the focus of the old one is gone.
  requestAnimationFrame(() => focusComposer(slot));
  if (session?.live && (session.status === "idle" || session.status === "error")) {
    void call("sessions.close", { sessionId: session.id }).catch((e: unknown) => toast.error(t.chat.send.processNotClosed, errorMessage(e)));
  }
}

export async function compactSession(sessionId: string) {
  try {
    queryClient.setQueryData(keys.session(sessionId), await call("sessions.send", { sessionId, text: "/compact", attachments: [] }));
  } catch (e) {
    toast.error(t.chat.send.compactFailed, errorMessage(e));
  }
}

/** "Claude stoppt …" shows on the click; the sidecar's status follows. */
export async function stopSession(sessionId: string) {
  const key = keys.session(sessionId);
  const before = queryClient.getQueryData<Session>(key);
  const busy = !!before && (before.status === "running" || before.status === "waiting_approval" || before.status === "starting");
  if (busy) queryClient.setQueryData(key, { ...before, status: "stopping" as const });
  try {
    await call("sessions.stop", { sessionId });
    if (busy) toast.notify({ tone: "stopped", title: t.chat.send.stopped, body: t.chat.send.stoppedDetail });
  } catch (e) {
    const now = queryClient.getQueryData<Session>(key);
    if (before && now?.status === "stopping") queryClient.setQueryData(key, before);
    toast.error(t.chat.send.stopFailed, errorMessage(e));
  }
}
