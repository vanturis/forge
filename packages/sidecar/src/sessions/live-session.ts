import { withoutImageMarks, type AgentId, type ApiRetry, type BackgroundTask, type ContextUsage, type FastModeStatus, type SessionStatus, type SubagentProgress } from "@forge/protocol";
import type { ApprovalDecision, ApprovalRequest, RuntimeSession } from "../claude/runtime.js";
import type { Normalizer } from "../claude/normalize.js";
import type { ProfileConfig } from "../policy/profiles.js";
import { REPLAY_FLAG } from "../claude/runtime.js";
import { de } from "../i18n/de/index.js";
import { en } from "../i18n/en/index.js";
import { tr } from "../i18n/index.js";

export interface PendingApproval {
  req: ApprovalRequest;
  resolve: (d: ApprovalDecision) => void;
}

/** A session with a running CLI process in this app instance. */
export interface LiveSession {
  /** who leads it; what depends on Claude's limits, sign-in or transcripts stays out of the others */
  agent: AgentId;
  rt: RuntimeSession;
  normalizer: Normalizer;
  pending: Map<string, PendingApproval>;
  profile: ProfileConfig;
  projectDir: string;
  /** set by stop(); a result after an interrupt is not an error */
  interrupting: boolean;
  /** set by close()/shutdown(); the process is ending, new messages must not go to it */
  closing: boolean;
  /** status detail recorded when the process has ended (why it was closed) */
  endDetail?: string;
  /** a CLI turn runs (started by a message, the Claude app or a finished background task) */
  turnActive: boolean;
  /** resolves when the process has ended (onEnd ran) */
  ended: Promise<void>;
  markEnded: () => void;
  /** user message ids already in the timeline (own sends, imports, echoes) */
  seenUuids: Set<string>;
  /** a turn started by a message from the Claude app (Remote Control) */
  remoteTurn: { sawMessage: boolean } | null;
  /** still running background tasks, keyed by task id; ends with the process */
  background: Map<string, BackgroundTask>;
  /** subagents of the current turn with their latest progress, keyed by task id */
  subagents: Map<string, SubagentProgress>;
  /** task id -> the tool call that started it, from task_started (background_tasks_changed does not name it) */
  taskToolUse: Map<string, string>;
  /** context window usage after the last turn */
  context: ContextUsage | null;
  /** Claude Code's guess at the next message, from after the last turn until the next one starts */
  suggestion: string | null;
  /** the failed API request the turn waits to send again; null once an answer arrives */
  retry: ApiRetry | null;
  /** estimated thinking tokens of the running turn; null until the turn thinks */
  thinkingTokens: number | null;
  /** tokens of the thinking block that runs now; 0 outside of one */
  thinkingBlock: number;
  /** when thinkingTokens was last published (ms) */
  thinkingPublishedAt: number;
  /** Fast Mode as the CLI last reported it (system/init, result); missing until it said so */
  fast?: FastModeStatus | null;
  /** the CLI reported a turn of its own (session_state_changed) that has no result yet */
  cliTurn: boolean;
  /** plugins changed while the session worked; they are loaded once its turn has ended */
  reloadPending: boolean;
  /** system/init named plugins that did not load (plugin_errors); reloaded once after the first turn */
  pluginsMissing: boolean;
  /** why Claude Code refused to start (result startup_failure_reason), for the error message at the end */
  startupFailure: string | null;
}

/** Statuses in which the CLI may be touching files. */
export const BUSY: SessionStatus[] = ["starting", "running", "waiting_approval"];

/** Title of a session started without a prompt (older versions opened one for the Claude app); replaced by the first message. */
export function remotePlaceholderTitle(): string {
  return tr().core.sessions.remotePlaceholderTitle;
}

/** The placeholder title in either language: the language may have changed since the session started. */
export function isRemotePlaceholderTitle(title: string | null | undefined): boolean {
  return title === de.core.sessions.remotePlaceholderTitle || title === en.core.sessions.remotePlaceholderTitle;
}

/** Enough to recognise echoes and find the last known message in a transcript; older ids are not needed. */
const SEEN_UUIDS_KEEP = 500;

export function pruneSeenUuids(seen: Set<string>) {
  if (seen.size <= SEEN_UUIDS_KEEP * 2) return;
  const drop = seen.size - SEEN_UUIDS_KEEP;
  let i = 0;
  for (const id of seen) {
    if (i++ >= drop) break;
    seen.delete(id);
  }
}

/** Ends the process. It stays in the live map until onEnd runs, but must not take new messages. */
export function closeLive(live: LiveSession) {
  live.closing = true;
  live.rt.close();
}

/** On Windows the SDK ends a closed CLI only after about 7 s (stdin end, 2 s grace, 5 s until SIGKILL). */
export const CLOSE_WAIT_MS = 10_000;
/** After the tree was killed its end is reported within moments. */
const KILL_WAIT_MS = 2_000;

/** True once the process has ended, false if that took longer than `ms`. */
export async function endedWithin(live: LiveSession, ms: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([live.ended.then(() => true), new Promise<boolean>((r) => (timer = setTimeout(() => r(false), ms)))]);
  } finally {
    clearTimeout(timer);
  }
}

/** Closes the process and waits for its end; one that does not end within `graceMs` is killed with its tree. True when it ended. */
export async function endLive(live: LiveSession, graceMs = CLOSE_WAIT_MS): Promise<boolean> {
  if (!live.closing) closeLive(live);
  if (await endedWithin(live, graceMs)) return true;
  try {
    live.rt.kill();
  } catch {
    /* already gone */
  }
  return endedWithin(live, KILL_WAIT_MS);
}

export function titleFrom(prompt: string): string {
  const first = (withoutImageMarks(prompt) || prompt.trim()).split(/\r?\n/)[0] ?? "";
  return first.length > 80 ? first.slice(0, 77) + "…" : first;
}

/** Claude Code rejected the sign-in (never signed in, expired or revoked). */
export function isAuthFailure(msg: string): boolean {
  return /not logged in|please run \/login|invalid api key|authenticat|oauth token has expired|token has been revoked/i.test(msg);
}

/**
 * The error of a failed or ended CLI process in plain words. `startupFailure` is the result's
 * startup_failure_reason, when Claude Code refused to start.
 */
export function describeRuntimeError(e: unknown, startupFailure: string | null = null): string {
  const msg = e instanceof Error ? e.message : String(e);
  const s = tr().core.sessions;
  switch (startupFailure) {
    case "resume_target_not_found":
      return s.resumeTargetNotFound;
    case "consumer_terms_review_in_terminal":
      return s.consumerTermsTerminal;
    case "consumer_terms_accept_on_web":
      return s.consumerTermsWeb(/https:\/\/\S+/.exec(msg)?.[0]?.replace(/[).,]+$/, "") ?? null);
    case "sideload_flags_disabled":
      return s.sideloadDisabled;
    case "cli_version_too_old":
      return s.cliTooOld;
  }
  if (isAuthFailure(msg)) {
    return tr().core.sessions.authFailed;
  }
  // The second text is the SDK's, for a CLI from before hooks could block on failure (2.1.317).
  if (new RegExp(`unknown option.*${REPLAY_FLAG}`, "i").test(msg) || /does not honor onFailure/i.test(msg)) {
    return tr().core.sessions.cliTooOld;
  }
  if (/ENOENT|failed to launch/i.test(msg)) return tr().core.sessions.cliNotStarted;
  return msg.slice(0, 2000);
}
