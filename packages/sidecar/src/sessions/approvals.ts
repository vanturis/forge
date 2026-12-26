import { randomUUID } from "node:crypto";
import os from "node:os";
import type { ElicitationRequest, ElicitationResult } from "@anthropic-ai/claude-agent-sdk";
import { ELICITATION_TOOL, elicitationContent, elicitationFields, elicitationUrl, ForgeError, type PermissionMode } from "@forge/protocol";
import type { ApprovalDecision, ApprovalRequest } from "../claude/runtime.js";
import { truncateInput } from "../claude/normalize.js";
import type { GitEngine } from "../git/git.js";
import { checkToolUse, claudePlansDir, needsBranch, readsInside, writesOutsideProject, type GuardViolation } from "../policy/guard.js";
import { blockedTools, NO_NETWORK_TAG } from "../policy/profiles.js";
import { redact } from "../policy/redact.js";
import type { LiveSession } from "./live-session.js";
import type { SessionCore } from "./session-core.js";
import { tr } from "../i18n/index.js";

/** Tools that ask the user something instead of doing something; answered in their own cards. */
const QUESTION_TOOL = "AskUserQuestion";
const PLAN_TOOL = "ExitPlanMode";
const INTERACTIVE_TOOLS = new Set([QUESTION_TOOL, PLAN_TOOL, ELICITATION_TOOL]);

const UNANSWERED_CAPABILITY = "ask_user_question_unanswered_v1";

function questionTexts(input: Record<string, unknown>): string[] {
  const list = Array.isArray(input.questions) ? (input.questions as Array<{ question?: unknown }>) : [];
  return list.flatMap((q) => (typeof q?.question === "string" ? [q.question] : []));
}

const guardError = (): GuardViolation => ({ rule: "guard-error", message: tr().core.sessions.guardError });

export interface ApprovalHost {
  /** reason recorded when the CLI aborts an open prompt */
  abortReason(sessionId: string): string;
  /** an accepted plan moved the session out of plan mode */
  syncPermissionMode(sessionId: string, mode: PermissionMode): void;
  /** whether the running CLI announced this capability in system/init */
  cliSupports(capability: string): boolean;
  /** current tags of the session's project */
  projectTags(sessionId: string): readonly string[];
  /** what to answer a session that starts the project's dev server in its own shell, which FORGE runs; null for any other command */
  ownServerHint?(sessionId: string, command: string): Promise<string | null>;
  /** folders of the other projects the user mentioned in the session ("@Name") */
  mentionedDirs?(sessionId: string): string[];
}

/** Denies every open prompt of a process (stop, end, shutdown). */
export function denyPending(live: LiveSession, message: string) {
  for (const p of [...live.pending.values()]) p.resolve({ behavior: "deny", message });
}

/**
 * FORGE's side of tool permissions: the hard policy check before every tool call (PreToolUse hook)
 * and the approval prompts of the CLI, answered in the UI or on the phone. Every decision is written
 * to the approvals audit table.
 */
export class ApprovalGate {
  constructor(
    private readonly core: SessionCore,
    private readonly git: GitEngine,
    private readonly host: ApprovalHost,
  ) {}

  /** The blocklist for a call in a conversation that is no session of FORGE (Remote Control, started on the phone). */
  async guardElsewhere(cwd: string, toolName: string, input: Record<string, unknown>): Promise<string | null> {
    try {
      const v = checkToolUse(toolName, input, {
        projectDir: cwd,
        confineWritesToProject: false,
        currentBranch: needsBranch(toolName, input) ? await this.currentBranch(cwd) : null,
        home: os.homedir(),
        disabledRules: new Set(this.core.db.getSettings().disabledPolicyRules),
      });
      return v?.message ?? null;
    } catch {
      return guardError().message;
    }
  }

  async guard(id: string, live: LiveSession, toolName: string, input: Record<string, unknown>, toolUseId: string | null): Promise<GuardViolation | null> {
    // Decide first; logging comes after and must never turn a deny into an allow.
    let v: GuardViolation | null;
    try {
      v =
        this.blockedTool(id, live, toolName) ??
        (await this.checkCalls(live, [[toolName, input], ...commandsIn(toolName, input).map((command): [string, Record<string, unknown>] => ["Bash", { command }])]));
    } catch {
      v = guardError();
    }
    if (v) {
      try {
        this.core.record(id, { type: "policy.blocked", toolUseId, toolName, rule: v.rule, message: v.message });
        this.core.db.recordApproval({
          sessionId: id,
          requestId: toolUseId ?? randomUUID(),
          toolName,
          input: redact(truncateInput(input).input),
          decision: "deny",
          scope: "once",
          source: "policy",
          reason: v.rule,
        });
      } catch {
        /* the deny stands even if it could not be logged */
      }
    }
    return v ?? this.ownServer(id, toolName, input);
  }

  private async checkCalls(live: LiveSession, calls: Array<[string, Record<string, unknown>]>): Promise<GuardViolation | null> {
    for (const [name, input] of calls) {
      const v = checkToolUse(name, input, {
        projectDir: live.projectDir,
        confineWritesToProject: live.profile.confineWritesToProject,
        // only a push needs the branch; looking it up on every tool call would spawn git each time
        currentBranch: needsBranch(name, input) ? await this.currentBranch(live.projectDir) : null,
        home: os.homedir(),
        extraWriteDirs: [claudePlansDir()],
        disabledRules: new Set(this.core.db.getSettings().disabledPolicyRules),
      });
      if (v) return v;
    }
    return null;
  }

  /** Commands a session was already pointed to FORGE's dev server for. */
  private readonly pointed = new Map<string, Set<string>>();

  /** Said once per command: whoever runs it again has a reason of its own. No rule of the blocklist, so it is not logged as one. */
  private async ownServer(id: string, toolName: string, input: Record<string, unknown>): Promise<GuardViolation | null> {
    if ((toolName !== "Bash" && toolName !== "PowerShell") || typeof input.command !== "string") return null;
    const command = input.command.trim();
    const pointed = this.pointed.get(id) ?? new Set();
    if (pointed.has(command)) return null;
    const message = await this.host.ownServerHint?.(id, command).catch(() => null);
    if (!message) return null;
    this.pointed.set(id, pointed.add(command));
    return { rule: "dev-server", message };
  }

  /** A prompt of the CLI: answered here where the user already decided, otherwise shown as a card. */
  fromCli(id: string, live: LiveSession, req: ApprovalRequest, signal: AbortSignal): Promise<ApprovalDecision> {
    if (this.readsMentionedProject(id, live, req)) return Promise.resolve({ behavior: "allow", scope: "once" });
    const decided = this.withoutUser(id, live, req);
    return decided ? Promise.resolve(decided) : this.request(id, live, req, signal);
  }

  /** Always asks the user, in every profile. */
  request(id: string, live: LiveSession, req: ApprovalRequest, signal: AbortSignal): Promise<ApprovalDecision> {
    const allowSessionScope = live.profile.allowSessionScope && !req.suppressAlwaysAllow && !INTERACTIVE_TOOLS.has(req.toolName);
    const { input, truncated } = truncateInput(req.input);
    this.core.record(id, {
      type: "approval.request",
      requestId: req.requestId,
      toolUseId: req.toolUseId,
      toolName: req.toolName,
      input,
      title: req.title,
      description: req.description,
      reason: req.reason,
      allowSessionScope,
      outsideProject: writesOutsideProject(req.toolName, req.input, live.projectDir, os.homedir(), [claudePlansDir()]),
      ...(truncated ? { inputTruncated: true } : {}),
    });
    this.core.setStatus(id, "waiting_approval", req.title ?? req.toolName);
    return new Promise<ApprovalDecision>((resolve) => {
      const finish = (d: ApprovalDecision, source: "user" | "abort", scope: "once" | "session") => {
        if (!live.pending.delete(req.requestId)) return;
        try {
          this.core.record(id, {
            type: "approval.resolved",
            requestId: req.requestId,
            decision: d.behavior,
            scope,
            source,
            message: d.behavior === "deny" ? d.message : null,
            ...(d.behavior === "allow" && isAnswers(d.updatedInput?.answers) ? { answers: d.updatedInput.answers } : {}),
          });
          this.core.db.recordApproval({
            sessionId: id,
            requestId: req.requestId,
            toolName: req.toolName,
            input: redact(input),
            decision: d.behavior,
            scope,
            source,
            reason: d.behavior === "deny" ? d.message : null,
          });
          if (this.core.live.get(id) === live && live.pending.size === 0) this.core.setStatus(id, live.turnActive ? "running" : "idle");
        } finally {
          // The CLI waits for this answer; a failed log write must not leave it hanging.
          resolve(d);
        }
      };
      live.pending.set(req.requestId, {
        req,
        resolve: (d) => finish(d, "user", d.behavior === "allow" ? d.scope : "once"),
      });
      // With Remote Control the prompt may also have been answered in the Claude app.
      signal.addEventListener("abort", () => finish({ behavior: "deny", message: this.host.abortReason(id) }, "abort", "once"), { once: true });
    });
  }

  /**
   * bypassPermissions still prompts for some calls: Claude Code asks before every rm or rmdir whose target
   * it cannot work out (variables, globs after a cd, bash -c). Without questions means without these too;
   * FORGE's own policy check ran before. Questions and plans are answers only the user can give.
   * In plan mode an autonomous session is not asked either: the CLI prompts only for what may change
   * something, and that waits for the accepted plan. Null: the user decides.
   */
  private withoutUser(id: string, live: LiveSession, req: ApprovalRequest): ApprovalDecision | null {
    if (INTERACTIVE_TOOLS.has(req.toolName)) return null;
    const mode = this.core.db.getSession(id)?.permissionMode;
    if (mode === "bypassPermissions") {
      this.logUnasked(id, req, "allow", "profile", req.reason);
      return { behavior: "allow", scope: "once" };
    }
    if (mode === "plan" && live.profile.permissionMode === "bypassPermissions") {
      this.logUnasked(id, req, "deny", "profile", "plan-mode");
      return { behavior: "deny", message: tr().core.sessions.planModeBlocked };
    }
    return null;
  }

  private logUnasked(id: string, req: ApprovalRequest, decision: "allow" | "deny", source: "mention" | "profile", reason: string | null) {
    this.core.db.recordApproval({
      sessionId: id,
      requestId: req.requestId,
      toolName: req.toolName,
      input: redact(truncateInput(req.input).input),
      decision,
      scope: "once",
      source,
      reason,
    });
  }

  /**
   * Reading in a project the user mentioned with "@Name" needs no prompt: the mention is the go-ahead.
   * The hard policy check (credentials) ran before; writes there still ask or are refused.
   */
  private readsMentionedProject(id: string, live: LiveSession, req: ApprovalRequest): boolean {
    try {
      if (!this.host.mentionedDirs || !readsInside(req.toolName, req.input, live.projectDir, this.host.mentionedDirs(id), os.homedir())) return false;
      this.logUnasked(id, req, "allow", "mention", null);
      return true;
    } catch {
      // Unsure whether it applies: the user decides as usual.
      return false;
    }
  }

  /** An MCP server asks the user for input. A declined or failed prompt never reaches the server as an answer. */
  async elicit(id: string, live: LiveSession, req: ElicitationRequest, signal: AbortSignal): Promise<ElicitationResult> {
    const mode = req.mode === "url" ? "url" : "form";
    const url = mode === "url" ? elicitationUrl(req.url) : null;
    if (mode === "url" && !url) return { action: "decline" };
    const requestId = randomUUID();
    const d = await this.request(
      id,
      live,
      {
        requestId,
        toolUseId: `elicitation-${requestId}`,
        toolName: ELICITATION_TOOL,
        input: { serverName: req.serverName, message: req.message, mode, ...(url ? { url } : {}), ...(req.requestedSchema ? { schema: req.requestedSchema } : {}) },
        title: req.title ?? req.displayName ?? req.serverName,
        description: req.description ?? null,
        reason: null,
        suppressAlwaysAllow: true,
      },
      signal,
    );
    if (d.behavior === "deny") return { action: signal.aborted ? "cancel" : "decline" };
    const content = d.updatedInput?.content as Extract<ElicitationResult, { action: "accept" }>["content"] | undefined;
    return { action: "accept", ...(content ? { content } : {}) };
  }

  respond(sessionId: string, requestId: string, decision: "allow" | "deny", scope: "once" | "session", message?: string, answers?: Record<string, string>) {
    const live = this.core.live.get(sessionId);
    const p = live?.pending.get(requestId);
    if (!live || !p) throw new ForgeError("NOT_FOUND", tr().core.sessions.approvalGone);
    const tool = p.req.toolName;
    if (decision === "deny") {
      const m = tr().core.sessions;
      const fallback = tool === QUESTION_TOOL ? m.questionDeclined : tool === PLAN_TOOL ? m.planDeclined : m.deniedByUser;
      p.resolve({ behavior: "deny", message: message?.trim() || fallback });
      return { ok: true };
    }
    if (tool === ELICITATION_TOOL) {
      if (p.req.input.mode === "url") {
        p.resolve({ behavior: "allow", scope: "once" });
        return { ok: true };
      }
      const { content, missing, invalid } = elicitationContent(elicitationFields(p.req.input), answers ?? {});
      if (missing.length || invalid.length) throw new ForgeError("VALIDATION", tr().core.sessions.elicitationInvalid([...missing, ...invalid].join(", ")));
      // Not stored as `answers`: what a server asks for stays out of the session history.
      p.resolve({ behavior: "allow", scope: "once", updatedInput: { content } });
      return { ok: true };
    }
    if (tool === QUESTION_TOOL) {
      const given = Object.fromEntries(Object.entries(answers ?? {}).filter(([, v]) => v.trim()));
      if (!Object.keys(given).length) throw new ForgeError("VALIDATION", tr().core.sessions.answerOne);
      // Claude learns which questions stayed open instead of reading the gap as an answer.
      const open = questionTexts(p.req.input).filter((q) => !given[q]);
      const annotations = open.length && this.host.cliSupports(UNANSWERED_CAPABILITY) ? { annotations: Object.fromEntries(open.map((q) => [q, { unanswered: "skipped" }])) } : {};
      p.resolve({ behavior: "allow", scope: "once", updatedInput: { ...p.req.input, answers: given, ...annotations } });
      return { ok: true };
    }
    if (tool === PLAN_TOOL) {
      // Accepting the plan leaves plan mode for the mode of the project's profile, like the CLI dialog.
      const mode = live.profile.permissionMode;
      p.resolve({ behavior: "allow", scope: "once", mode });
      this.host.syncPermissionMode(sessionId, mode);
      return { ok: true };
    }
    if (scope === "session" && !(live.profile.allowSessionScope && !p.req.suppressAlwaysAllow)) {
      throw new ForgeError("POLICY_DENIED", tr().core.sessions.noSessionScope);
    }
    p.resolve({ behavior: "allow", scope });
    return { ok: true };
  }

  /** disallowedTools is fixed at process start; a later stricter profile or a new no-network tag is enforced here. */
  private blockedTool(id: string, live: LiveSession, toolName: string): GuardViolation | null {
    if (live.profile.disallowedTools.includes(toolName)) return { rule: "profile-tool", message: tr().core.sessions.profileForbidsTool(live.profile.label, toolName) };
    if (blockedTools(live.profile, this.host.projectTags(id)).includes(toolName)) return { rule: "no-network", message: tr().core.sessions.tagForbidsTool(NO_NETWORK_TAG, toolName) };
    return null;
  }

  private async currentBranch(dir: string): Promise<string | null> {
    try {
      const r = await this.git.exec(dir, ["rev-parse", "--abbrev-ref", "HEAD"]);
      return r.code === 0 ? r.stdout.trim() : null;
    } catch {
      return null;
    }
  }
}

/**
 * Shell commands a FORGE tool only stores or hands on: FORGE runs them later, past the check of shell calls. So
 * they go through the blocklist here, like a command the session runs itself.
 */
export function commandsIn(toolName: string, input: unknown): string[] {
  if (!toolName.startsWith("mcp__forge__") || !input || typeof input !== "object") return [];
  return Object.entries(input).flatMap(([key, v]): string[] => {
    if (typeof v === "string") {
      if (/command$/.test(key)) return [v];
      if (key !== "args") return [];
      try {
        return commandsIn(toolName, JSON.parse(v));
      } catch {
        return [];
      }
    }
    return commandsIn(toolName, v);
  });
}

function isAnswers(v: unknown): v is Record<string, string> {
  return !!v && typeof v === "object" && Object.values(v).every((x) => typeof x === "string");
}
