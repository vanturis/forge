import { randomUUID } from "node:crypto";
import { AGENT_NAMES, ForgeError, takesMessagesWhileWorking, type AgentReturnRef, type Attachment, type Session, type ProviderMessageRef, type TaskMessageRef, type TextSpan } from "@forge/protocol";
import { buildAttachmentBlocks, fitMessageText, type Spill } from "../claude/attachments.js";
import type { OutgoingMessage } from "../claude/runtime.js";
import { BUSY, endLive, isRemotePlaceholderTitle, titleFrom, type LiveSession } from "./live-session.js";
import type { RemoteBridge } from "./remote-bridge.js";
import type { SessionCore } from "./session-core.js";
import type { TurnAutomation } from "./turn-automation.js";
import { tr } from "../i18n/index.js";

export interface TurnHost {
  /** no process runs for the session: start one with the message */
  resume(sessionId: string, text: string, attachments: Attachment[], source?: MessageSource, task?: TaskTurn): Promise<Session>;
  /** a message from FORGE (composer, forge_control) or an automatic one reached the timeline */
  userMessage(sessionId: string, text: string, source?: MessageSource): void;
  /** stores what is too large for a message (long texts, big attachments) for Claude to read */
  spill: Spill;
  /** keeps the images of a message for the chat, by its uuid */
  keepImages?: (sessionId: string, uuid: string, images: Array<{ data: string; mimeType: string }>) => Promise<unknown>;
  /** a further note for Claude with the next message (returned agents); null: none */
  note?: (sessionId: string) => string | null;
  /** what the program does not know of the chat, before the message `uuid`; null: nothing */
  unread?: (sessionId: string, uuid: string) => string | null;
  /** other AI providers the text names: the note that hands them the work, and who; null: none */
  providers?: (sessionId: string, text: string, plain: readonly TextSpan[]) => Promise<{ note: string; choices: ProviderMessageRef[] } | null>;
  /** where the other projects lie that the text mentions with "@Name"; null: it mentions none */
  mentions?: (sessionId: string, text: string) => string | null;
}

/** "auto": FORGE continues after a usage limit; the timeline marks the message as automatic. */
export type MessageSource = "auto";

/**
 * Claude reads `note` before the text; the timeline shows only the text, and names what it is about:
 * a message written to a background task (`ref`), or finished parallel agents FORGE reports (`agents`).
 * Without a note it is an ordinary message of the user, `plain` the names of providers in it that are only words.
 */
export interface TaskTurn {
  ref?: TaskMessageRef;
  agents?: AgentReturnRef[];
  note?: string;
  plain?: readonly TextSpan[];
}

/** A user turn built for sending; recorded in the timeline only right before it is handed to the CLI. */
export interface BuiltTurn {
  msg: OutgoingMessage;
  meta: Array<{ name: string; mediaType: string; size: number }>;
  source?: MessageSource;
  task?: TaskMessageRef;
  agents?: AgentReturnRef[];
  providers?: ProviderMessageRef[];
  plain?: TextSpan[];
}

/**
 * User messages on their way to the CLI: a message starts a turn, joins the running one, or waits
 * until the previous turn's tests and auto-commit are done.
 */
export class TurnDispatch {
  /** messages recorded since the session's last turn result: what a failed turn was asked to do */
  private readonly sinceResult = new Map<string, BuiltTurn[]>();
  /** sends in progress per session */
  private readonly sending = new Map<string, number>();
  /** held messages on their way to the CLI (reading git status first); Stop takes them back */
  private readonly delivering = new Map<string, Set<{ cancelled: boolean }>>();

  constructor(
    private readonly core: SessionCore,
    private readonly automation: TurnAutomation,
    private readonly remote: RemoteBridge,
    private readonly host: TurnHost,
  ) {}

  /** A CLI turn started: counted for the auto-commit check and shown as running. */
  markRunning(id: string, live: LiveSession) {
    live.turnActive = true;
    this.automation.noteTurnStart(id);
    const status = this.core.db.getSession(id)?.status;
    if (status !== "running" && status !== "waiting_approval") this.core.setStatus(id, "running");
  }

  /** A turn the CLI started without a FORGE send: a message from the Claude app, or one it had queued. */
  cliTurnStarted(id: string, live: LiveSession, fromRemote: boolean) {
    if (fromRemote) {
      live.remoteTurn = { sawMessage: false };
      const rec = this.core.db.getSession(id);
      if (rec) void this.automation.captureBaseline(id, rec.cwd);
    }
    this.markRunning(id, live);
  }

  /** Builds the outgoing turn (text + attachment blocks + id); a turn that starts now gets a fresh baseline. */
  async build(sessionId: string, text: string, attachments: Attachment[], newTurn: boolean, source?: MessageSource, task?: TaskTurn): Promise<BuiltTurn> {
    const rec = this.core.db.getSession(sessionId);
    // A message sent mid-turn joins the running turn; its baseline must stay the one from the turn start.
    if (rec && newTurn) await this.automation.captureBaseline(sessionId, rec.cwd);
    const { blocks, meta } = attachments.length ? await buildAttachmentBlocks(attachments, this.host.spill) : { blocks: [], meta: [] };
    // The timeline shows what Claude got: a shortened text names the file with the full one.
    const fitted = await fitMessageText(text, this.host.spill);
    // Only what the user wrote refers to projects; an agent's answer or an automatic message does not.
    const fromUser = !task?.note && !source;
    const mentions = !fromUser ? null : this.mentionNote(sessionId, text);
    const named = fromUser ? await this.providerNote(sessionId, text, task?.plain ?? []) : null;
    // A long text is shortened for the timeline: only what still stands there can be marked.
    const plain = (task?.plain ?? []).filter((p) => p.end <= fitted.length);
    const notes = [task?.note, mentions, named?.note].filter((n): n is string => !!n).map((n) => ({ type: "text" as const, text: n }));
    const uuid = randomUUID();
    const images = blocks.flatMap((b) => (b.type === "image" && b.source.type === "base64" ? [{ data: b.source.data, mimeType: b.source.media_type }] : []));
    // The chat shows them right away and later on; a full disk must not keep the message from going out.
    if (images.length) await this.host.keepImages?.(sessionId, uuid, images).catch(() => null);
    return {
      msg: { text: fitted, blocks: [...notes, ...blocks], uuid, ...(source === "auto" ? { synthetic: true } : {}) },
      meta,
      ...(source ? { source } : {}),
      ...(task?.ref ? { task: task.ref } : {}),
      ...(task?.agents?.length ? { agents: task.agents } : {}),
      ...(named?.choices.length ? { providers: named.choices } : {}),
      ...(plain.length ? { plain } : {}),
    };
  }

  private async providerNote(sessionId: string, text: string, plain: readonly TextSpan[]) {
    try {
      return (await this.host.providers?.(sessionId, text, plain)) ?? null;
    } catch {
      return null;
    }
  }

  /** A note that cannot be built must not keep the message from going out. */
  private mentionNote(sessionId: string, text: string): string | null {
    try {
      return this.host.mentions?.(sessionId, text) ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Adds what auto-commit and auto-push did since Claude's last message, as blocks before the text.
   * Taken at delivery, after the post-turn work is done; the timeline keeps showing only the user's text.
   */
  withNote(sessionId: string, msg: OutgoingMessage): OutgoingMessage {
    const notes = [this.host.unread?.(sessionId, msg.uuid) ?? null, this.automation.takeNote(sessionId), this.host.note?.(sessionId) ?? null].filter((n): n is string => !!n);
    return notes.length ? { ...msg, blocks: [...notes.map((text) => ({ type: "text" as const, text })), ...msg.blocks] } : msg;
  }

  record(sessionId: string, t: BuiltTurn) {
    this.core.live.get(sessionId)?.seenUuids.add(t.msg.uuid);
    this.core.record(sessionId, { type: "user.message", text: t.msg.text, uuid: t.msg.uuid, ...(t.meta.length ? { attachments: t.meta } : {}), ...(t.source ? { source: t.source } : {}), ...(t.task ? { task: t.task } : {}), ...(t.agents ? { agents: t.agents } : {}), ...(t.providers ? { providers: t.providers } : {}), ...(t.plain ? { plain: t.plain } : {}) });
    this.sinceResult.set(sessionId, [...(this.sinceResult.get(sessionId) ?? []), t]);
    this.titleFromFirstMessage(sessionId, t.msg.text);
    this.host.userMessage(sessionId, t.msg.text, t.source);
  }

  /** The messages of the turn that just ended; forgotten with it, so their attachments are not kept. */
  takeTurnMessages(sessionId: string): BuiltTurn[] {
    const sent = this.sinceResult.get(sessionId) ?? [];
    this.sinceResult.delete(sessionId);
    return sent;
  }

  /** A message is on its way into the session (building, waiting for a closing process). */
  isSending(sessionId: string): boolean {
    return (this.sending.get(sessionId) ?? 0) > 0;
  }

  async send(sessionId: string, text: string, attachments: Attachment[] = [], source?: MessageSource, task?: TaskTurn): Promise<Session> {
    // Counted from the first synchronous step on, so the idle check never closes the process under a message.
    this.sending.set(sessionId, (this.sending.get(sessionId) ?? 0) + 1);
    try {
      return await this.sendNow(sessionId, text, attachments, source, task);
    } finally {
      const n = (this.sending.get(sessionId) ?? 1) - 1;
      if (n > 0) this.sending.set(sessionId, n);
      else this.sending.delete(sessionId);
    }
  }

  private async sendNow(sessionId: string, text: string, attachments: Attachment[], source?: MessageSource, task?: TaskTurn): Promise<Session> {
    let live = this.core.live.get(sessionId);
    if (live?.closing) {
      // close() was called but the process has not ended yet: its input queue no longer takes messages.
      await endLive(live);
      live = this.core.live.get(sessionId);
      if (live?.closing) throw new ForgeError("SESSION_BUSY", tr().core.sessions.closingRetry);
    }
    if (!live) return this.host.resume(sessionId, text, attachments, source, task);
    if (live.pending.size > 0) throw new ForgeError("SESSION_BUSY", tr().core.sessions.answerApprovalFirst);
    const rec = this.core.db.getSession(sessionId);
    const status = rec?.status;
    // What FORGE sends itself may wait for the end of the turn; the user is told instead.
    if (!source && live.turnActive && !takesMessagesWhileWorking(rec?.agent)) throw new ForgeError("SESSION_BUSY", tr().core.providers.waitsForTurn(AGENT_NAMES[rec!.agent!]));
    const turn = await this.build(sessionId, text, attachments, !this.automation.isBusy(sessionId) && !(status && BUSY.includes(status)), source, task);
    return this.deliver(sessionId, live, turn);
  }

  /** Sends an already built turn again (after compacting a full context) into the running process. */
  async resend(sessionId: string, turn: BuiltTurn): Promise<Session> {
    const live = this.core.live.get(sessionId);
    if (!live || live.closing) throw new ForgeError("SESSION_BUSY", tr().core.sessions.endedBeforeResend);
    const rec = this.core.db.getSession(sessionId);
    if (rec && !this.automation.isBusy(sessionId) && !BUSY.includes(rec.status)) await this.automation.captureBaseline(sessionId, rec.cwd);
    return this.deliver(sessionId, live, turn);
  }

  private deliver(sessionId: string, live: LiveSession, turn: BuiltTurn): Session {
    // Re-checked after the await: nothing is recorded for a message that cannot be delivered.
    if (this.core.live.get(sessionId) !== live || live.closing) throw new ForgeError("SESSION_BUSY", tr().core.sessions.endedBeforeSend);
    if (live.pending.size > 0) throw new ForgeError("SESSION_BUSY", tr().core.sessions.answerApprovalFirst);
    this.record(sessionId, turn);
    if (this.automation.isBusy(sessionId)) {
      this.hold(sessionId, live, turn.msg);
    } else {
      // While a turn runs the CLI queues the message and folds it in after the current tool step.
      live.rt.sendMessage(this.withNote(sessionId, turn.msg));
      this.markRunning(sessionId, live);
    }
    return this.core.get(sessionId);
  }

  /** Holds a message until the previous turn's tests and auto-commit are done, so they see only that turn. */
  hold(id: string, live: LiveSession, msg: OutgoingMessage) {
    this.core.setStatus(id, "running", tr().core.sessions.waitingForAutomation);
    this.automation.hold(id, {
      deliver: () => this.automation.track(this.deliverHeld(id, live, msg)),
      drop: (reason) => this.core.record(id, { type: "error", message: tr().core.sessions.messageDropped(reason), retryable: true }),
    });
  }

  /** Takes back held messages that are just being delivered; returns how many there were. */
  cancelDeliveries(id: string): number {
    const open = [...(this.delivering.get(id) ?? [])].filter((d) => !d.cancelled);
    for (const d of open) d.cancelled = true;
    return open.length;
  }

  private async deliverHeld(id: string, live: LiveSession, msg: OutgoingMessage) {
    const rec = this.core.db.getSession(id);
    const delivery = { cancelled: false };
    const open = this.delivering.get(id) ?? new Set();
    this.delivering.set(id, open.add(delivery));
    try {
      if (rec) await this.automation.captureBaseline(id, rec.cwd);
    } finally {
      open.delete(delivery);
      if (!open.size) this.delivering.delete(id);
    }
    if (delivery.cancelled) {
      this.core.record(id, { type: "error", message: tr().core.sessions.messageDropped("Gestoppt"), retryable: true });
      return;
    }
    if (this.core.live.get(id) !== live || live.closing) {
      this.core.record(id, { type: "error", message: tr().core.sessions.messageDroppedEnded, retryable: true });
      return;
    }
    live.rt.sendMessage(this.withNote(id, msg));
    this.markRunning(id, live);
    // clears the "waiting for tests" detail
    this.core.setStatus(id, "running");
  }

  /** A session started without a prompt takes its title from the first message, from either side. */
  titleFromFirstMessage(id: string, text: string) {
    const rec = this.core.db.getSession(id);
    if (!isRemotePlaceholderTitle(rec?.title) || !text.trim()) return;
    this.core.publish(this.core.db.updateSession(id, { title: titleFrom(text) }));
    this.remote.retitle(id);
  }
}
