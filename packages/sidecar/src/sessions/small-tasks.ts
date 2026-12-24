import { spawn } from "node:child_process";
import os from "node:os";
import { AGENT_NAMES, enabledAgents, ForgeError, ForgeUsagePurpose, type AgentId } from "@forge/protocol";
import { locateClaude, sessionEnv } from "../claude/environment.js";
import type { ClaudeRuntime, CompleteOptions } from "../claude/runtime.js";
import type { Db } from "../persistence/db.js";
import type { ProviderService } from "../providers/provider-service.js";
import { agentTokens, type ProviderEvent, type RunUsage } from "../providers/types.js";
import { GROUP_SPAWN, killTree, onFinished } from "../util/proc.js";
import { tr } from "../i18n/index.js";
import { isAuthFailure } from "./live-session.js";

export type SmallTaskOptions = Pick<CompleteOptions, "purpose" | "effort" | "model"> & { cwd: string };

const TIMEOUT_MS = 3 * 60_000;
/** How vendors call their small, fast models. */
const SMALL = /\b(?:mini|nano|luna|flash|lite)\b/i;

/**
 * Short texts FORGE has written for the user: commit messages, titles, summaries, merged knowledge. They
 * go to Claude Code where it is set up and switched on, else to the provider the user works with, or to the one they chose.
 */
export class SmallTasks {
  private providers: Pick<ProviderService, "offered" | "helper" | "modelsOf" | "platform" | "home"> | null = null;

  constructor(
    private readonly db: Pick<Db, "getSettings"> & Partial<Pick<Db, "recordClaudeUsage">>,
    private readonly runtime: Pick<ClaudeRuntime, "complete" | "completeJson">,
    private readonly scratch = os.tmpdir(),
  ) {}

  useProviders(providers: SmallTasks["providers"]) {
    this.providers = providers;
  }

  /** Who would do it, best first; the next one steps in when nobody is signed in there. */
  private candidates(): AgentId[] {
    const s = this.db.getSettings();
    const claude = enabledAgents(s).includes("claude") && locateClaude(s.claudePath) ? (["claude"] as const) : [];
    const offered = this.providers?.offered() ?? [];
    // The one that leads new sessions is known to work.
    const others = [...offered].sort((a, b) => Number(b === s.defaultAgent) - Number(a === s.defaultAgent));
    const all: AgentId[] = [...claude, ...others];
    const wanted = s.smallTasksAgent;
    return wanted && all.includes(wanted) ? [wanted, ...all.filter((a) => a !== wanted)] : all;
  }

  /** null: nobody is there for it */
  available(): AgentId | null {
    return this.candidates()[0] ?? null;
  }

  private async first<T>(job: (agent: AgentId) => Promise<T>): Promise<T> {
    const agents = this.candidates();
    if (!agents.length) throw new ForgeError("CLAUDE_NOT_INSTALLED", tr().core.sessions.claudeNotFound);
    for (const [i, agent] of agents.entries()) {
      try {
        return await job(agent);
      } catch (e) {
        const signedOut = e instanceof ForgeError ? e.code === "CONFLICT" : isAuthFailure(e instanceof Error ? e.message : String(e));
        if (!signedOut || i === agents.length - 1) throw e;
      }
    }
    throw new Error("unreachable");
  }

  /** `model`: who wrote it, for the note under the text; "codex:<model>" for another provider */
  complete(prompt: string, o: SmallTaskOptions): Promise<{ text: string; model: string }> {
    return this.first(async (agent) => {
      if (agent === "claude") return { text: await this.runtime.complete(prompt, { ...o, ...this.claude() }), model: o.model };
      return this.ask(agent, prompt, o);
    });
  }

  completeJson(prompt: string, schema: Record<string, unknown>, o: SmallTaskOptions): Promise<{ value: unknown; model: string }> {
    return this.first(async (agent) => {
      if (agent === "claude") return { value: await this.runtime.completeJson(prompt, schema, { ...o, ...this.claude() }), model: o.model };
      const { text, model } = await this.ask(agent, `${prompt}\n\n${tr().core.providers.jsonOnly(JSON.stringify(schema))}`, o);
      return { value: jsonIn(text), model };
    });
  }

  private claude() {
    return { claudePath: locateClaude(this.db.getSettings().claudePath)!, env: sessionEnv() };
  }

  /** Runs in an empty place: everything needed is in the prompt, and nothing of the project gets read or changed. */
  private async ask(agent: AgentId, prompt: string, o: SmallTaskOptions): Promise<{ text: string; model: string }> {
    const service = this.providers!;
    // Merging must not lose anything, so it gets the model the user chose; the rest needs speed.
    const small = o.model === "haiku" ? ((await service.modelsOf(agent).catch(() => [])).find((m) => SMALL.test(m.label))?.value ?? null) : null;
    const h = await service.helper(agent, small);
    const efforts = (await service.modelsOf(agent).catch(() => [])).find((m) => m.value === h.model)?.efforts ?? [];
    const { args, input } = h.adapter.run(
      { prompt, write: false, image: false, model: h.model, effort: small && efforts.includes("low") ? "low" : h.effort, subagentEffort: null, threadId: null, references: [] },
      { platform: service.platform, home: service.home, cwd: this.scratch, env: h.env, logFile: process.platform === "win32" ? "NUL" : "/dev/null" },
    );
    const read = h.adapter.reader();
    let answer = "";
    let error = "";
    let ok = false;
    let stderr = "";
    let usage: RunUsage | undefined;
    const startedAt = Date.now();
    const apply = (e: ProviderEvent) => {
      if (e.type === "text") answer = e.text;
      else if (e.type === "error") error = e.message;
      else if (e.type === "end") {
        ok = e.ok;
        if (e.answer) answer = e.answer;
        usage = e.usage;
      }
    };
    await new Promise<void>((resolve) => {
      const child = spawn(h.program, args, { cwd: this.scratch, env: h.env, shell: false, windowsHide: true, stdio: ["pipe", "pipe", "pipe"], ...GROUP_SPAWN });
      const timer = setTimeout(() => killTree(child), TIMEOUT_MS);
      let buffer = "";
      const line = (l: string) => {
        try {
          for (const e of read(JSON.parse(l) as Record<string, unknown>)) apply(e);
        } catch {
          // A line that is no event of the program.
        }
      };
      child.stdout.setEncoding("utf8").on("data", (d: string) => {
        const lines = (buffer + d).split("\n");
        buffer = lines.pop() ?? "";
        lines.filter((l) => l.trim()).forEach(line);
      });
      child.stderr.setEncoding("utf8").on("data", (d: string) => {
        stderr = (stderr + d).slice(-2000);
        if (h.adapter.needsLogin(stderr)) killTree(child);
      });
      for (const s of [child.stdin, child.stdout, child.stderr]) s.on("error", () => {});
      child.on("error", (e) => (error = e.message));
      onFinished(child, () => {
        clearTimeout(timer);
        if (buffer.trim()) line(buffer);
        resolve();
      });
      child.stdin.end(input, "utf8");
    });
    if (usage) this.db.recordClaudeUsage?.({ ...agentTokens(agent, h.model, usage), kind: "assist", purpose: ForgeUsagePurpose.safeParse(o.purpose).data ?? "other", durationMs: Date.now() - startedAt, apiCalls: 1, isError: !ok });
    if (h.adapter.needsLogin(stderr)) throw new ForgeError("CONFLICT", tr().core.providers.notSignedIn(AGENT_NAMES[agent]));
    if (!ok || !answer.trim()) throw new ForgeError("CLAUDE_RUNTIME", `${AGENT_NAMES[agent]}: ${error || stderr.trim().split(/\r?\n/).at(-1) || tr().core.providers.noAnswer}`);
    return { text: answer, model: `${agent}:${h.model ?? ""}` };
  }
}

/** The object in an answer that should be nothing else, also inside a code block. */
export function jsonIn(text: string): unknown {
  const from = text.indexOf("{");
  const to = text.lastIndexOf("}");
  if (from < 0 || to < from) return null;
  try {
    return JSON.parse(text.slice(from, to + 1));
  } catch {
    return null;
  }
}
