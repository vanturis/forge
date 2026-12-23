import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PermissionMode, SessionEventBody } from "@forge/protocol";
import { FORGE_MCP } from "../claude/runtime.js";
import { tr } from "../i18n/index.js";
import { obj, text } from "../providers/types.js";
import { GROUP_SPAWN, killTree, onFinished } from "../util/proc.js";
import { OUTPUT_FRAME } from "./acp-driver.js";
import type { DriverHost, DriverOptions } from "./driver.js";
import type { ForgeMcpAccess } from "./forge-mcp-server.js";
import { ASK_USER, PRESENT_PLAN } from "./lead-tools.js";
import { antigravityHookCall, HOOK_TIMEOUT_S, type GuardedCall, type RemoteGuard } from "./remote-guard.js";
import type { Json } from "./json-rpc.js";

/** Where the user finds the conversation, in a browser; the Antigravity app lists it by itself. */
export const ANTIGRAVITY_REMOTE_URL = "https://antigravity.google.com";
const LOG_EVERY_MS = 500;
const CONNECT_MS = 45_000;

export interface AgyRemoteOptions {
  options: DriverOptions;
  conversationId: string;
  mcp: ForgeMcpAccess | null;
  instructions: string;
  host: DriverHost;
  guard: RemoteGuard;
  /** the policy; a message when the call must not run */
  check(call: GuardedCall, toolUseId: string): Promise<string | null>;
  /** what the conversation says now, as the program stored it */
  history(): Promise<SessionEventBody[]>;
  onStatus(state: "connecting" | "connected" | "error", message?: string): void;
  /** for tests: in place of the program's own arguments */
  args?(log: string): string[];
}

/**
 * An Antigravity conversation while FORGE has nothing to say in it: `agy --remote-control`, the way Google
 * offers to steer a session from the phone. The interface FORGE otherwise uses (`agy acp`) has no switch for it.
 * What happens there comes back through hooks; FORGE's own next message ends it and goes on over ACP.
 */
export class AgyRemote {
  private child: ChildProcess | null = null;
  private readonly dir: string;
  private readonly log: string;
  private unlisten: () => void = () => {};
  private timer: ReturnType<typeof setInterval> | undefined;
  /** a turn from the phone is running */
  turn = false;
  /** messages of the conversation already in the chat */
  private known = 0;
  private syncing: Promise<void> = Promise.resolve();
  private stopped = false;

  constructor(private readonly o: AgyRemoteOptions) {
    this.dir = path.join(o.guard.dir, "antigravity", o.conversationId);
    this.log = path.join(this.dir, "agy.log");
  }

  async start() {
    this.o.onStatus("connecting");
    const { options: d, guard } = this.o;
    await guard.start();
    await this.files();
    this.known = (await this.o.history().catch(() => [])).length;
    if (this.stopped) return;
    this.unlisten = guard.listen("antigravity", this.o.conversationId, (e) => this.heard(e));
    const child = spawn(d.program, this.o.args?.(this.log) ?? agyRemoteArgs(d, this.o.conversationId, this.dir, this.log, !!this.o.mcp), {
      cwd: d.cwd,
      env: d.env,
      shell: false,
      windowsHide: true,
      // Without an input at all it neither waits for one nor switches to answering once.
      stdio: ["ignore", "ignore", "pipe"],
      ...GROUP_SPAWN,
    });
    this.child = child;
    let stderr = "";
    child.stderr!.on("data", (b: Buffer) => (stderr = (stderr + b.toString("utf8")).slice(-2000)));
    child.stderr!.on("error", () => {});
    child.on("error", (e) => (stderr ||= e.message));
    onFinished(child, () => {
      if (this.stopped) return;
      clearInterval(this.timer);
      this.endTurn(false, stderr);
      this.o.onStatus("error", stderr.trim().split(/\r?\n/).at(-1) || tr().core.remote.agyEnded);
    });
    this.watch();
  }

  /** What the program reads besides the project: FORGE's hook, tools and instructions, for this conversation only. */
  private async files() {
    const at = path.join(this.dir, ".agents");
    await mkdir(path.join(at, "rules"), { recursive: true });
    const run = [{ type: "command", command: this.o.guard.command("antigravity", this.o.conversationId), timeout: HOOK_TIMEOUT_S }];
    const all = [{ matcher: "*", hooks: run }];
    await writeFile(path.join(at, "hooks.json"), JSON.stringify({ forge: { PreToolUse: all, PostToolUse: all, PreInvocation: run, Stop: run } }));
    await writeFile(path.join(at, "rules", "forge.md"), this.o.instructions);
    const { mcp } = this.o;
    // Questions and plans go through Antigravity's own, which the phone shows.
    await writeFile(path.join(at, "mcp_config.json"), JSON.stringify({ mcpServers: mcp ? { [FORGE_MCP]: { serverUrl: mcp.url, headers: { Authorization: `Bearer ${mcp.token}` }, disabledTools: [ASK_USER, PRESENT_PLAN] } } : {} }), { mode: 0o600 });
    await rm(this.log, { force: true });
  }

  /** The program says in its log whether the phone can reach it. */
  private watch() {
    const until = Date.now() + CONNECT_MS;
    this.timer = setInterval(() => {
      void readFile(this.log, "utf8").then(
        (log) => {
          if (this.stopped) return;
          if (/\[remote-control[^\]]*\] Connection status: Connected/.test(log)) this.o.onStatus("connected");
          else if (/disabled by organization policy|not enabled for your account/i.test(log)) this.o.onStatus("error", tr().core.remote.agyNotAllowed);
          else if (Date.now() < until) return;
          else this.o.onStatus("error", tr().core.remote.agyNoConnection);
          clearInterval(this.timer);
        },
        () => {},
      );
    }, LOG_EVERY_MS);
    this.timer.unref?.();
  }

  private async heard(e: Json): Promise<string | null> {
    const event = text(e.hookEventName);
    // A subagent has a conversation of its own; its calls are checked, but not shown as the session's.
    const own = text(e.conversationId) === this.o.conversationId;
    if (own && event !== "Stop" && !this.turn && !this.stopped) {
      this.turn = true;
      this.o.host.outsideMessage(randomUUID(), text(e.lastUserInput));
    }
    if (event === "PreToolUse") {
      const { id, ...call } = antigravityHookCall(e, this.o.options.platform === "win32" ? "PowerShell" : "Bash");
      const toolUseId = id || randomUUID();
      if (own) this.o.host.tool(toolUseId, call.name, call.input);
      const refusal = await this.o.check(call, toolUseId);
      if (refusal && own) this.o.host.toolEnd(toolUseId, refusal, true);
      return refusal;
    }
    if (event === "PostToolUse" && own) this.o.host.toolEnd(text(obj(e.toolCall).id), resultText(e.result), !!text(e.error));
    // The hook must not wait for it: the program only stores the answer after it.
    if (event === "Stop" && own && e.fullyIdle !== false) this.endTurn(true, text(e.error));
    return null;
  }

  private endTurn(ok: boolean, error: string) {
    if (!this.turn) return;
    this.turn = false;
    this.syncing = this.answers().then(() => this.o.host.outsideEnd({ ok: ok && !error, error: error || null }));
  }

  /** Hooks carry no answers, so they come from the stored conversation. */
  private async answers() {
    let list: SessionEventBody[] = [];
    // Stored a moment after the hook.
    for (const wait of [400, 1200, 2500]) {
      await new Promise((r) => setTimeout(r, wait));
      list = await this.o.history().catch(() => []);
      if (list.length > this.known && list.at(-1)?.type === "assistant.text") break;
    }
    const fresh = list.slice(this.known);
    this.known = Math.max(this.known, list.length);
    for (const b of fresh) if (b.type === "assistant.text") this.o.host.textEnd(b.messageId, b.text);
  }

  /** Hands the conversation back; what the phone said is in the chat by then. */
  async stop() {
    this.stopped = true;
    clearInterval(this.timer);
    if (this.child) killTree(this.child);
    this.unlisten();
    this.stopped = true;
    if (this.turn) {
      this.turn = false;
      this.o.host.outsideEnd({ ok: false, interrupted: true });
    }
    await this.syncing;
    await rm(this.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
  }

  kill(sync = false) {
    this.stopped = true;
    clearInterval(this.timer);
    if (this.child) killTree(this.child, { sync });
    this.unlisten();
    void rm(this.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
  }
}

const MODES: Partial<Record<PermissionMode, string>> = { plan: "plan", acceptEdits: "accept-edits" };

/** Flags of `agy` as documented; the settings hold for this process only. */
export function agyRemoteArgs(d: DriverOptions, conversationId: string, dir: string, log: string, tools: boolean): string[] {
  const settings = {
    // The rights the session has in FORGE. Without questions means the same as there: the hook still looks at every call.
    toolPermission: d.mode === "bypassPermissions" ? "always-proceed" : "request-review",
    ...(tools ? { permissions: { allow: [`mcp(${FORGE_MCP}/*)`] } } : {}),
  };
  return [
    "--remote-control",
    "--conversation",
    conversationId,
    "--add-dir",
    dir,
    "--settings",
    JSON.stringify(settings),
    "--log-file",
    log,
    ...(MODES[d.mode] ? ["--mode", MODES[d.mode]!] : []),
    ...(d.model ? ["--model", d.model] : []),
    ...(d.effort ? ["--effort", d.effort] : []),
  ];
}

function resultText(result: unknown): string {
  if (typeof result === "string") return result.replace(OUTPUT_FRAME, "").replace(/^\s*\n/, "");
  const r = obj(result);
  return text(r.output) || text(r.Output) || text(r.text) || (Object.keys(r).length ? JSON.stringify(r) : "");
}
