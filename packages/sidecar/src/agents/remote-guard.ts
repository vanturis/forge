import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { obj, text } from "../providers/types.js";
import type { Json } from "./json-rpc.js";

const MAX_BODY = 32 * 1024 * 1024;
/** seconds; a hook that runs longer is ignored by both programs, so it has to answer well before */
export const HOOK_TIMEOUT_S = 60;

/** What a program's hook tells FORGE: a call about to run, one that ran, the start or the end of a turn. */
export type HookListener = (event: Json) => Promise<string | null>;

/**
 * Runs as a hook inside Codex and Antigravity. Both let a call through when a hook fails, so whatever goes
 * wrong here ends in a refusal. Address and token stand in the file next to it, not in the command line.
 */
const SCRIPT = `import { readFileSync } from "node:fs";
import path from "node:path";
const kind = process.argv[2], key = process.env.FORGE_GUARD_KEY && process.argv[3] === "-" ? process.env.FORGE_GUARD_KEY : process.argv[3];
let body = "";
for await (const d of process.stdin.setEncoding("utf8")) body += d;
let event = {};
try { event = JSON.parse(body); } catch {}
const call = !!(event.toolCall || event.tool_name) && !/^Post/.test(event.hookEventName || event.hook_event_name || "");
let refusal = null;
try {
  const at = JSON.parse(readFileSync(path.join(import.meta.dirname, "guard.json"), "utf8"));
  const r = await fetch(at.url + "/" + kind + "/" + encodeURIComponent(key || "-"), { method: "POST", headers: { authorization: "Bearer " + at.token }, body, signal: AbortSignal.timeout(${(HOOK_TIMEOUT_S - 10) * 1000}) });
  if (!r.ok) throw new Error(String(r.status));
  refusal = (await r.json()).refusal;
} catch {
  if (call) refusal = "FORGE could not check this call, so it does not run. / FORGE konnte diesen Aufruf nicht prüfen, er läuft deshalb nicht.";
}
if (kind === "antigravity") process.stdout.write(JSON.stringify(call && refusal ? { decision: "deny", reason: refusal } : {}));
else if (call && refusal) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: refusal } }));
`;

/** Tells the one hook all Codex processes share whose calls it is about; "-" for the process they share. */
export const GUARD_KEY = "FORGE_GUARD_KEY";

/**
 * FORGE's blocklist in front of every call of Codex and Antigravity. The programs decide themselves what they
 * ask about: reading they do without a word, and with orders from a phone or rules of the user more than that.
 */
export class RemoteGuard {
  private server: Server | null = null;
  private ready: Promise<void> | null = null;
  private readonly token = randomBytes(32).toString("base64url");
  private readonly listeners = new Map<string, HookListener>();

  constructor(readonly dir: string) {}

  /** `key`: whose events these are. */
  listen(kind: string, key: string, listener: HookListener): () => void {
    const id = `${kind}/${key}`;
    this.listeners.set(id, listener);
    return () => {
      if (this.listeners.get(id) === listener) this.listeners.delete(id);
    };
  }

  /** The command both programs start. PowerShell and sh read it alike as long as it begins with a bare word. */
  command(kind: string, key = "-"): string {
    const quoted = (s: string) => `"${s}"`;
    const node = process.platform === "win32" ? `& ${quoted(process.execPath)}` : quoted(process.execPath);
    return `${kind === "codex" ? node : quoted(process.execPath)} ${quoted(path.join(this.dir, "guard.mjs"))} ${kind} ${key}`;
  }

  start(): Promise<void> {
    this.ready ??= new Promise<void>((resolve, reject) => {
      const expected = Buffer.from(`Bearer ${this.token}`);
      const server = createServer((req, res) => {
        const given = Buffer.from(req.headers.authorization ?? "");
        // Only the hook; a web page that guesses the port sends an Origin.
        if (req.method !== "POST" || req.headers.origin || given.length !== expected.length || !timingSafeEqual(given, expected)) return void res.writeHead(401).end();
        void this.answer(req.url ?? "", req).then(
          (refusal) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ refusal })),
          () => res.writeHead(500).end(),
        );
      });
      server.once("error", (e) => {
        this.ready = null;
        reject(e);
      });
      server.listen(0, "127.0.0.1", () => {
        server.unref();
        try {
          // What a crash left behind; the tokens in there are void anyway.
          rmSync(path.join(this.dir, "antigravity"), { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
          mkdirSync(this.dir, { recursive: true });
          writeFileSync(path.join(this.dir, "guard.mjs"), SCRIPT);
          writeFileSync(path.join(this.dir, "guard.json"), JSON.stringify({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, token: this.token }), { mode: 0o600 });
          resolve();
        } catch (e) {
          reject(e instanceof Error ? e : new Error(String(e)));
        }
      });
      this.server = server;
    });
    return this.ready;
  }

  private async answer(url: string, body: AsyncIterable<Buffer>): Promise<string | null> {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of body) {
      if ((size += c.length) > MAX_BODY) throw new Error("too large");
      chunks.push(c);
    }
    const listener = this.listeners.get(decodeURIComponent(url.slice(1)));
    // Nobody there any more: the hook refuses what it was about to allow.
    if (!listener) throw new Error("unknown");
    return listener(JSON.parse(Buffer.concat(chunks).toString("utf8")) as Json);
  }

  close() {
    this.listeners.clear();
    this.server?.closeAllConnections();
    this.server?.close();
    this.server = null;
    this.ready = null;
  }
}

export interface GuardedCall {
  name: string;
  input: Record<string, unknown>;
}

/** A call of Codex's PreToolUse hook in the words of Claude Code's tools; a patch is one per file. */
export function codexHookCalls(event: Json, shell: string): GuardedCall[] {
  const name = text(event.tool_name);
  const input = obj(event.tool_input);
  if (name !== "apply_patch") return [{ name: name === "Bash" || name === "exec_command" ? shell : name, input: name === "exec_command" ? { command: text(input.cmd) || text(input.command) } : input }];
  const patch = text(input.command) || text(input.input);
  const files = [...patch.matchAll(/^\*\*\* (Add File|Update File|Delete File|Move to): (.+)$/gm)];
  return files.map(([, what, file]) => ({ name: what === "Add File" ? "Write" : "Edit", input: { file_path: file!.trim() } }));
}

const AGY_FILE = ["TargetFile", "AbsolutePath", "Path", "path", "FilePath", "file_path"];

/** The same for Antigravity: its tool names, arguments in CamelCase. */
export function antigravityHookCall(event: Json, shell: string): GuardedCall & { id: string } {
  const call = obj(event.toolCall);
  const args = obj(call.args);
  const id = text(call.id);
  const name = text(call.name);
  const file_path = AGY_FILE.map((k) => text(args[k])).find(Boolean) ?? "";
  if (name === "run_command") return { id, name: shell, input: { command: text(args.CommandLine), ...(text(args.toolSummary) ? { description: args.toolSummary } : {}) } };
  if (name === "write_file" || name === "write_to_file") return { id, name: "Write", input: { file_path, content: text(args.CodeContent) || text(args.Content) } };
  if (name === "edit_file" || /replace/.test(name)) return { id, name: "Edit", input: { file_path, old_string: text(args.TargetContent), new_string: text(args.ReplacementContent) } };
  if (name === "read_file" || name === "view_file") return { id, name: "Read", input: { file_path } };
  if (name === "call_mcp_tool") return { id, name: `mcp__${text(args.ServerName)}__${text(args.ToolName)}`, input: typeof args.Arguments === "string" ? parsed(args.Arguments) : obj(args.Arguments) };
  return { id, name: name || "tool", input: file_path ? { ...args, file_path } : args };
}

function parsed(json: string): Record<string, unknown> {
  try {
    return obj(JSON.parse(json));
  } catch {
    return {};
  }
}
