import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ProviderId } from "@forge/protocol";
import { greetCodex } from "../providers/codex-server.js";
import { obj, text } from "../providers/types.js";
import { JsonRpc, type Json } from "./json-rpc.js";
import { antigravityHookCall, codexHookCalls, HOOK_TIMEOUT_S, type GuardedCall, type RemoteGuard } from "./remote-guard.js";

const CALL_MS = 30_000;
const toml = (s: string) => JSON.stringify(s);

export interface HookContext {
  guard: RemoteGuard;
  /** whose calls these are; the hook sends it along */
  key: string;
  program: string;
  home: string;
  env: Record<string, string>;
}

/** The program does not run FORGE's hook, or not in a way FORGE knows. */
export class HookMissing extends Error {}

/**
 * How FORGE's check gets in front of every call of a program, reading included, whatever the program asks about
 * by itself. Nothing is written to the user's configuration; it holds for the one process.
 */
interface ProgramHook {
  /** arguments that hang it in; throws HookMissing when the program does not take it */
  args(c: HookContext): Promise<string[]>;
  /** the calls an event is about, in the words of Claude Code's tools; several files of one patch share an id */
  calls(event: Json, shell: string): Array<GuardedCall & { id: string }>;
  /** what args() left behind */
  release?(c: Pick<HookContext, "guard" | "key">): Promise<void>;
}

/** By program file and hook: an update of either is looked at again. */
const trusted = new Map<string, Promise<string[]>>();

/** `codex app-server` with FORGE's hook. Codex runs one only once its exact text is trusted, so FORGE says so for its own. */
export async function codexHookArgs(c: Omit<HookContext, "key">): Promise<string[]> {
  const command = c.guard.command("codex");
  const hook = ["-c", `hooks.PreToolUse=[{hooks=[{type="command",command=${toml(command)},timeout=${HOOK_TIMEOUT_S}}]}]`];
  const { mtimeMs, size } = await stat(c.program);
  const id = [c.program, mtimeMs, size, c.env.CODEX_HOME ?? "", command].join("\n");
  let found = trusted.get(id);
  if (!found) {
    found = codexTrust(c, hook, command);
    trusted.set(id, found);
    found.catch(() => trusted.delete(id));
  }
  return [...hook, ...(await found)];
}

async function codexTrust(c: Omit<HookContext, "key">, hook: string[], command: string): Promise<string[]> {
  const rpc = new JsonRpc({ program: c.program, args: ["app-server", ...hook], cwd: c.home, env: c.env, onNotify: () => {}, onRequest: () => Promise.reject(new Error("not supported")), onExit: () => {} });
  try {
    await greetCodex(rpc);
    const r = await rpc.call("hooks/list", { cwds: [c.home] }, CALL_MS);
    const own = (Array.isArray(r.data) ? r.data : [])
      .flatMap((d) => (Array.isArray(obj(d).hooks) ? (obj(d).hooks as unknown[]) : []))
      .map(obj)
      .find((h) => h.command === command && h.source === "sessionFlags");
    if (!own || !text(own.key) || !text(own.currentHash)) throw new HookMissing();
    return ["-c", `hooks.state={${toml(text(own.key))}={trusted_hash=${toml(text(own.currentHash))}}}`];
  } finally {
    rpc.kill();
  }
}

const agyDir = (c: Pick<HookContext, "guard" | "key">) => path.join(c.guard.dir, "antigravity", c.key);

export const PROGRAM_HOOKS: Record<ProviderId, ProgramHook> = {
  codex: {
    args: codexHookArgs,
    calls: (e, shell) => codexHookCalls(e, shell).map((call) => ({ ...call, id: text(e.tool_use_id) })),
  },
  antigravity: {
    // It reads hooks from every folder it was given; this one holds nothing else.
    args: async (c) => {
      const dir = agyDir(c);
      await mkdir(path.join(dir, ".agents"), { recursive: true });
      const hooks = [{ type: "command", command: c.guard.command("antigravity", c.key), timeout: HOOK_TIMEOUT_S }];
      await writeFile(path.join(dir, ".agents", "hooks.json"), JSON.stringify({ forge: { PreToolUse: [{ matcher: "*", hooks }] } }));
      return ["--add-dir", dir];
    },
    // A subagent's call carries its conversation in front in the chat (acp-driver.ts).
    calls: (e, shell) => {
      const call = antigravityHookCall(e, shell);
      const lead = text(e.rootConversationId) || text(e.conversationId);
      return [{ ...call, id: lead === text(e.conversationId) ? call.id : `${text(e.conversationId)}:${call.id}` }];
    },
    release: (c) => rm(agyDir(c), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }),
  },
};
