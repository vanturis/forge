import { tr } from "../i18n/index.js";
import { greetCodex } from "../providers/codex-server.js";
import { obj, text } from "../providers/types.js";
import { HOOK_TIMEOUT_S } from "./remote-guard.js";
import { JsonRpc, type Json, type JsonRpcOptions } from "./json-rpc.js";

const CALL_MS = 30_000;

/** How a driver talks to its program, alone with it or together with other sessions. */
export interface CodexLink {
  call(method: string, params?: Json, timeoutMs?: number): Promise<Json>;
  notify(method: string, params?: Json): void;
  kill(sync?: boolean): void;
}

export interface CodexPort extends Pick<JsonRpcOptions, "onNotify" | "onRequest" | "onExit"> {
  /** a helper or side question of this session */
  knows(threadId: string): boolean;
}

export interface HubStatus {
  state: "connecting" | "connected" | "error";
  message: string | null;
}

interface HubOptions {
  program(): Promise<string>;
  env(): Record<string, string>;
  home: string;
  /** the hook in front of every call, whoever ordered it */
  hook: string;
  onStatus(s: HubStatus): void;
  /** for tests: the program's own arguments */
  args?: string[];
}

const toml = (s: string) => JSON.stringify(s);

/**
 * One `codex app-server` for the Codex sessions that were running while Remote Control was on. ChatGPT sees a computer as one
 * place with all its conversations, so they have to live in one process; there FORGE and the phone follow
 * the same turns, and each may answer an approval.
 */
export class CodexHub {
  private rpc: JsonRpc | null = null;
  private starting: Promise<JsonRpc> | null = null;
  private readonly ports = new Map<CodexPort, Set<string>>();
  private environment: string | null = null;
  private said = "";
  private wanted = false;
  status: HubStatus = { state: "connecting", message: null };

  constructor(private readonly o: HubOptions) {}

  /** Starts the process where needed and connects it to ChatGPT. */
  async enable(): Promise<void> {
    if (this.wanted) return;
    this.wanted = true;
    this.set({ state: "connecting", message: null });
    try {
      const rpc = await this.server();
      // Only for this process: nothing that a later Codex would find switched on.
      await rpc.call("remoteControl/enable", { ephemeral: true }, CALL_MS);
    } catch (e) {
      this.set({ state: "error", message: e instanceof Error ? e.message : String(e) });
    }
  }

  /** Cuts the phone off at once; the process goes when the last session has left it. */
  async disable(): Promise<void> {
    if (!this.wanted) return;
    this.wanted = false;
    this.environment = null;
    await this.rpc?.call("remoteControl/disable", {}, CALL_MS).catch(() => {});
    this.leaveIfEmpty();
  }

  get active() {
    return this.wanted;
  }

  /** A code to type into the ChatGPT app; it is good for a few minutes. */
  async pair(): Promise<{ code: string; expiresAt: string }> {
    if (!this.rpc || !this.environment) throw new Error(this.status.message ?? tr().core.remote.codexNotConnected);
    const r = await this.rpc.call("remoteControl/pairing/start", { manualCode: true }, CALL_MS);
    const expires = Number(r.expiresAt);
    return { code: text(r.manualPairingCode) || text(r.pairingCode), expiresAt: new Date(expires < 1e12 ? expires * 1000 : expires).toISOString() };
  }

  async connect(port: CodexPort): Promise<CodexLink> {
    const threads = new Set<string>();
    this.ports.set(port, threads);
    let rpc: JsonRpc;
    try {
      rpc = await this.server();
    } catch (e) {
      this.ports.delete(port);
      throw e;
    }
    return {
      call: async (method, params, timeoutMs) => {
        // The process was greeted once for everybody.
        if (method === "initialize") return {};
        const r = await rpc.call(method, params, timeoutMs);
        const id = /^thread\/(?:start|resume|fork)$/.test(method) ? text(obj(r.thread).id) : "";
        if (id) threads.add(id);
        return r;
      },
      notify: (method, params) => (method === "initialized" ? undefined : rpc.notify(method, params)),
      kill: () => {
        if (!this.ports.delete(port)) return;
        for (const threadId of threads) {
          // With a process of its own they would end now as well.
          void rpc.call("thread/backgroundTerminals/clean", { threadId }, CALL_MS).catch(() => {});
          void rpc.call("thread/unsubscribe", { threadId }, CALL_MS).catch(() => {});
        }
        // Asked to leave first, so the next one can take the conversation over.
        setTimeout(() => this.leaveIfEmpty(), 300).unref();
      },
    };
  }

  close() {
    this.wanted = false;
    this.rpc?.kill(true);
    this.rpc = null;
    this.starting = null;
  }

  private leaveIfEmpty() {
    if (this.wanted || this.ports.size || !this.rpc) return;
    const rpc = this.rpc;
    this.rpc = null;
    this.starting = null;
    rpc.kill();
  }

  private set(s: HubStatus) {
    this.status = s;
    this.o.onStatus(s);
  }

  private server(): Promise<JsonRpc> {
    this.starting ??= this.launch().catch((e: unknown) => {
      this.starting = null;
      throw e;
    });
    return this.starting;
  }

  private async launch(): Promise<JsonRpc> {
    const program = await this.o.program();
    const base = this.o.args ?? ["app-server", "-c", `hooks.PreToolUse=[{hooks=[{type="command",command=${toml(this.o.hook)},timeout=${HOOK_TIMEOUT_S}}]}]`];
    const trust = this.o.args ? [] : await this.trust(program, base);
    this.said = "";
    const rpc: JsonRpc = new JsonRpc({
      program,
      args: [...base, ...trust],
      cwd: this.o.home,
      // Why ChatGPT refuses the computer stands only in the log.
      env: { ...this.o.env(), RUST_LOG: "error,codex_app_server_transport=warn" },
      onStderr: (s) => this.noteLog(s),
      onNotify: (method, params) => this.notified(method, params),
      onRequest: (method, params, id) => this.requested(method, params, id),
      onExit: (code, stderr) => {
        if (this.rpc !== rpc) return;
        this.rpc = null;
        this.starting = null;
        const ports = [...this.ports.keys()];
        this.ports.clear();
        if (this.wanted) this.set({ state: "error", message: tr().core.remote.codexEnded });
        this.wanted = false;
        for (const p of ports) p.onExit(code, stderr);
      },
    });
    this.rpc = rpc;
    await greetCodex(rpc);
    return rpc;
  }

  /**
   * Codex runs a hook only once its exact text is trusted. FORGE says so for its own, for this process alone:
   * the user's config.toml stays as it is.
   */
  private async trust(program: string, args: string[]): Promise<string[]> {
    const rpc = new JsonRpc({ program, args, cwd: this.o.home, env: this.o.env(), onNotify: () => {}, onRequest: () => Promise.reject(new Error("not supported")), onExit: () => {} });
    try {
      await greetCodex(rpc);
      const r = await rpc.call("hooks/list", { cwds: [this.o.home] }, CALL_MS);
      const hooks = (Array.isArray(r.data) ? r.data : []).map(obj).flatMap((d) => (Array.isArray(d.hooks) ? d.hooks : [])).map(obj);
      const own = hooks.find((h) => h.command === this.o.hook && h.source === "sessionFlags");
      // Without the check nobody may give orders from outside.
      if (!own) throw new Error(tr().core.remote.noGuard);
      return ["-c", `hooks.state={${toml(text(own.key))}={trusted_hash=${toml(text(own.currentHash))}}}`];
    } finally {
      rpc.kill();
    }
  }

  private noteLog(s: string) {
    this.said = (this.said + s).slice(-8000);
    if (this.status.state === "error" && !this.status.message) this.set({ state: "error", message: this.reason() });
  }

  private reason(): string | null {
    const m = tr().core.remote;
    if (/multi-factor/i.test(this.said)) return m.codexMfa;
    const refused = /HTTP (\d{3}[^,]*).*?body: (\{.*?\})/s.exec(this.said);
    return refused ? m.codexRefused(refused[1]!) : null;
  }

  private notified(method: string, p: Json) {
    if (method === "remoteControl/status/changed") {
      this.environment = text(p.environmentId) || null;
      if (!this.wanted) return;
      if (p.status === "connected") this.set({ state: "connected", message: null });
      else if (p.status === "errored") this.set({ state: "error", message: this.reason() });
      // It tries again by itself; the reason stays until that worked.
      else if (p.status === "connecting" && this.status.state !== "error") this.set({ state: "connecting", message: null });
      return;
    }
    const thread = text(p.threadId);
    if (!thread) return;
    this.owner(thread)?.onNotify(method, p);
  }

  private requested(method: string, p: Json, id?: unknown): Promise<unknown> {
    const port = this.owner(text(p.threadId));
    // A conversation only the phone has open: it answers there.
    if (!port) return new Promise(() => {});
    return port.onRequest(method, p, id);
  }

  private owner(thread: string): CodexPort | null {
    for (const [port, threads] of this.ports) if (threads.has(thread)) return port;
    return [...this.ports.keys()].find((p) => p.knows(thread)) ?? null;
  }
}
