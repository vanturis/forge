import { spawn, type ChildProcess, type ChildProcessWithoutNullStreams } from "node:child_process";
import { StringDecoder } from "node:string_decoder";
import { stripAnsi } from "../claude/setup.js";
import { GROUP_SPAWN, killTree, onFinished } from "../util/proc.js";

export type Json = Record<string, unknown>;

export interface JsonRpcOptions {
  program: string;
  args: string[];
  cwd: string;
  env: Record<string, string>;
  onNotify(method: string, params: Json): void;
  /** a request of the program; what it returns is the answer, a throw an error */
  onRequest(method: string, params: Json, id?: unknown): Promise<unknown>;
  onStderr?(text: string): void;
  /** the process is gone; stderr is its last output */
  onExit(code: number | null, stderr: string): void;
}

const STDERR_TAIL = 4000;
const MAX_LINE = 32 * 1024 * 1024;

/** How a driver talks to its program, alone with it or together with other sessions. */
export interface RpcLink {
  call(method: string, params?: Json, timeoutMs?: number): Promise<Json>;
  notify(method: string, params?: Json): void;
  kill(sync?: boolean): void;
}

/** A link that is still being made; what is asked meanwhile waits for it, and one no longer wanted ends at once. */
export function later(link: Promise<RpcLink>): RpcLink {
  let made: RpcLink | null = null;
  let gone = false;
  const ready = link.then((l) => {
    if (gone) l.kill();
    return (made = l);
  });
  ready.catch(() => {});
  return {
    call: async (method, params, timeoutMs) => (made ?? (await ready)).call(method, params, timeoutMs),
    notify: (method, params) => (made ? made.notify(method, params) : void ready.then((l) => l.notify(method, params), () => {})),
    kill: (sync) => {
      gone = true;
      made?.kill(sync);
    },
  };
}

/** Starts the program, with arguments that may take a moment to work out. */
export function connect(o: JsonRpcOptions, more?: () => Promise<string[]>): RpcLink {
  return more ? later(more().then((args) => new JsonRpc({ ...o, args: [...o.args, ...args] }))) : new JsonRpc(o);
}

/** JSON-RPC in both directions with a program over its stdin and stdout, one message per line. */
export class JsonRpc {
  private readonly child: ChildProcess;
  private readonly open = new Map<number, { resolve(v: Json): void; reject(e: Error): void }>();
  private nextId = 0;
  private stderr = "";
  private ended = false;

  constructor(private readonly o: JsonRpcOptions) {
    const child = spawn(o.program, o.args, { cwd: o.cwd, env: o.env, shell: false, windowsHide: true, stdio: ["pipe", "pipe", "pipe"], ...GROUP_SPAWN }) as ChildProcessWithoutNullStreams;
    this.child = child;
    const decoder = new StringDecoder("utf8");
    let buffer = "";
    child.stdout.on("data", (d: Buffer) => {
      buffer += decoder.write(d);
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      if (buffer.length > MAX_LINE) buffer = "";
      for (const l of lines) this.line(l);
    });
    child.stderr.on("data", (d: Buffer) => {
      this.stderr = (this.stderr + d.toString("utf8")).slice(-STDERR_TAIL);
      o.onStderr?.(d.toString("utf8"));
    });
    for (const s of [child.stdin, child.stdout, child.stderr]) s.on("error", () => {});
    child.on("error", (e) => {
      this.stderr ||= e.message;
      this.exited(null);
    });
    onFinished(child, (code) => this.exited(code));
  }

  private exited(code: number | null) {
    if (this.ended) return;
    this.ended = true;
    const stderr = stripAnsi(this.stderr).trim();
    for (const p of this.open.values()) p.reject(new Error(stderr.split(/\r?\n/).at(-1) || `exit ${code ?? "?"}`));
    this.open.clear();
    this.o.onExit(code, stderr);
  }

  private line(raw: string) {
    if (!raw.trim()) return;
    let m: Json;
    try {
      m = JSON.parse(raw) as Json;
    } catch {
      return;
    }
    if (!m || typeof m !== "object") return;
    const params = (m.params && typeof m.params === "object" ? m.params : {}) as Json;
    if (typeof m.method === "string") {
      if (m.id === undefined) return this.o.onNotify(m.method, params);
      const { id, method } = m as { id: unknown; method: string };
      void this.o.onRequest(method, params, id).then(
        (result) => this.write({ id, result: result ?? null }),
        (e: unknown) => this.write({ id, error: { code: -32601, message: e instanceof Error ? e.message : String(e) } }),
      );
      return;
    }
    const waiting = typeof m.id === "number" ? this.open.get(m.id) : undefined;
    if (!waiting) return;
    this.open.delete(m.id as number);
    if (m.error) waiting.reject(new Error(String((m.error as Json).message ?? "error")));
    else waiting.resolve((m.result && typeof m.result === "object" ? m.result : {}) as Json);
  }

  private write(message: Json) {
    if (!this.ended) this.child.stdin?.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  }

  call(method: string, params: Json = {}, timeoutMs?: number): Promise<Json> {
    if (this.ended) return Promise.reject(new Error("closed"));
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timer = timeoutMs ? setTimeout(() => this.open.delete(id) && reject(new Error(`${method}: timeout`)), timeoutMs) : undefined;
      this.open.set(id, {
        resolve: (v) => (clearTimeout(timer), resolve(v)),
        reject: (e) => (clearTimeout(timer), reject(e)),
      });
      this.write({ id, method, params });
    });
  }

  notify(method: string, params?: Json) {
    this.write({ method, ...(params ? { params } : {}) });
  }

  kill(sync = false) {
    killTree(this.child, { sync });
  }
}
