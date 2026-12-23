import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { ProviderId, SlashCommand } from "@forge/protocol";
import { greetCodex } from "../providers/codex-server.js";
import { obj, text } from "../providers/types.js";
import { tr } from "../i18n/index.js";
import { JsonRpc, type Json } from "./json-rpc.js";

const TIMEOUT_MS = 30_000;
const PAGE = 50;

const list = (v: unknown): Json[] => (Array.isArray(v) ? v : []).map(obj);

export interface ProgramAccess {
  program: string;
  cwd: string;
  env: Record<string, string>;
}

/** The program cannot go back to that message by itself. */
export class CannotGoBack extends Error {}

/** Codex holds a conversation until its last process is gone, which takes a moment after it was ended. */
export async function whenFree<T>(job: () => Promise<T>, waits = [150, 300, 600, 1200, 2000]): Promise<T> {
  for (const ms of waits) {
    try {
      return await job();
    } catch (e) {
      if (!/active writer/i.test(e instanceof Error ? e.message : String(e))) throw e;
      await new Promise((r) => setTimeout(r, ms));
    }
  }
  return job();
}

/** The turn a message of the user started; null when it only joined one or is not there any more. */
export async function codexTurnOf(rpc: Pick<JsonRpc, "call">, threadId: string, uuid: string): Promise<string | null> {
  let cursor: string | null = null;
  do {
    const r: Json = await rpc.call("thread/turns/list", { threadId, limit: PAGE, itemsView: "full", ...(cursor ? { cursor } : {}) }, TIMEOUT_MS);
    for (const t of list(r.data)) {
      const messages = list(t.items).filter((i) => i.type === "userMessage");
      const at = messages.findIndex((i) => i.clientId === uuid);
      if (at >= 0) return at === 0 ? text(t.id) : null;
    }
    cursor = text(r.nextCursor) || null;
  } while (cursor);
  return null;
}

/** What Codex offers with "/": its skills, and two commands of its own the interface does not list. */
export function codexCommands(skills: Json): SlashCommand[] {
  const m = tr().core.providers;
  return [
    { name: "compact", description: m.commandCompact, argumentHint: "", builtin: true },
    { name: "review", description: m.commandReview, argumentHint: m.commandReviewHint, builtin: true },
    ...codexSkills(skills).map((s) => ({ name: s.name, description: s.description, argumentHint: "" })),
  ];
}

export function codexSkills(r: Json): Array<{ name: string; path: string; description: string }> {
  return list(r.data)
    .flatMap((d) => list(d.skills))
    .filter((s) => s.enabled !== false && text(s.name))
    .map((s) => ({ name: text(s.name), path: text(s.path), description: text(obj(s.interface).shortDescription) || text(s.shortDescription) || text(s.description) }));
}

export const acpCommands = (update: Json): SlashCommand[] =>
  list(update.availableCommands).map((c) => ({ name: text(c.name), description: text(c.description), argumentHint: text(obj(c.input).hint) }));

/** A program started for a moment, without a conversation of its own. */
async function withServer<T>(p: ProgramAccess, args: string[], onNotify: (method: string, params: Json) => void, job: (rpc: JsonRpc) => Promise<T>): Promise<T> {
  const rpc = new JsonRpc({ program: p.program, args, cwd: p.cwd, env: p.env, onNotify, onRequest: () => Promise.reject(new Error("not supported")), onExit: () => {} });
  try {
    return await job(rpc);
  } finally {
    rpc.kill();
  }
}

/** Work on stored conversations that needs no running session. */
interface Conversations {
  /** a copy, up to the message (null: all of it); throws CannotGoBack */
  fork(p: ProgramAccess, id: string, before: string | null): Promise<string>;
  delete(p: ProgramAccess, id: string): Promise<void>;
  commands(p: ProgramAccess): Promise<SlashCommand[]>;
}

const codex: Conversations = {
  fork: (p, id, before) =>
    withServer(p, ["app-server"], () => {}, async (rpc) => {
      await greetCodex(rpc);
      const beforeTurnId = before ? await codexTurnOf(rpc, id, before) : null;
      if (before && !beforeTurnId) throw new CannotGoBack();
      const r = await rpc.call("thread/fork", { threadId: id, cwd: p.cwd, excludeTurns: true, ...(beforeTurnId ? { beforeTurnId } : {}) }, TIMEOUT_MS);
      return text(obj(r.thread).id);
    }),
  delete: (p, id) =>
    withServer(p, ["app-server"], () => {}, async (rpc) => {
      await greetCodex(rpc);
      try {
        await whenFree(() => rpc.call("thread/delete", { threadId: id }, TIMEOUT_MS));
      } catch (e) {
        // One that branches build on cannot go; archived, at least Codex no longer lists it.
        await rpc.call("thread/archive", { threadId: id }, TIMEOUT_MS).catch(() => {});
        throw e;
      }
    }),
  commands: (p) =>
    withServer(p, ["app-server"], () => {}, async (rpc) => {
      await greetCodex(rpc);
      return codexCommands(await rpc.call("skills/list", { cwds: [p.cwd] }, TIMEOUT_MS));
    }),
};

const hello = { protocolVersion: 1, clientInfo: { name: "forge", title: "FORGE", version: "1" }, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false } };

const antigravity: Conversations = {
  fork: (p, id, before) => {
    if (before) return Promise.reject(new CannotGoBack());
    return withServer(p, ["acp"], () => {}, async (rpc) => {
      await rpc.call("initialize", hello, TIMEOUT_MS);
      return text((await rpc.call("session/fork", { sessionId: id, cwd: p.cwd, mcpServers: [] }, TIMEOUT_MS)).sessionId);
    });
  },
  delete: async (p, id) => {
    await promisify(execFile)(p.program, ["conversations", "clean", "--yes", id], { cwd: p.cwd, env: p.env, timeout: TIMEOUT_MS, windowsHide: true });
  },
  commands: (p) => {
    let found: (c: SlashCommand[]) => void;
    const commands = new Promise<SlashCommand[]>((r) => (found = r));
    return withServer(p, ["acp"], (_method, params) => {
      const u = obj(params.update);
      if (u.sessionUpdate === "available_commands_update") found(acpCommands(u));
    }, async (rpc) => {
      await rpc.call("initialize", hello, TIMEOUT_MS);
      await rpc.call("session/new", { cwd: p.cwd, mcpServers: [] }, TIMEOUT_MS);
      return Promise.race([commands, new Promise<SlashCommand[]>((r) => setTimeout(() => r([]), 5_000).unref())]);
    });
  },
};

export const CONVERSATIONS: Record<ProviderId, Conversations> = { codex, antigravity };
