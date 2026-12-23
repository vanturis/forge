import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { ExternalSession, ProviderId, SessionEventBody, SlashCommand } from "@forge/protocol";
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
  /** hides it in the program's own list, or shows it again; missing where the program has no such mark */
  archive?(p: ProgramAccess, id: string, archived: boolean): Promise<void>;
  rename?(p: ProgramAccess, id: string, title: string): Promise<void>;
  commands(p: ProgramAccess): Promise<SlashCommand[]>;
  /** the program's conversations of this folder, newest first; FORGE's own are among them */
  list(p: ProgramAccess): Promise<ExternalSession[]>;
  /** what was said in one, for the timeline of a session that goes on with it */
  history(p: ProgramAccess, id: string): Promise<SessionEventBody[]>;
}

const LIST_LIMIT = 40;
const line = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, 200);
const said = (messageId: string, t: string): SessionEventBody => ({ type: "assistant.text", messageId, index: 0, text: t });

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
  archive: (p, id, archived) =>
    withServer(p, ["app-server"], () => {}, async (rpc) => {
      await greetCodex(rpc);
      await whenFree(() => rpc.call(archived ? "thread/archive" : "thread/unarchive", { threadId: id }, TIMEOUT_MS));
    }),
  rename: (p, id, name) =>
    withServer(p, ["app-server"], () => {}, async (rpc) => {
      await greetCodex(rpc);
      await whenFree(() => rpc.call("thread/name/set", { threadId: id, name }, TIMEOUT_MS));
    }),
  commands: (p) =>
    withServer(p, ["app-server"], () => {}, async (rpc) => {
      await greetCodex(rpc);
      return codexCommands(await rpc.call("skills/list", { cwds: [p.cwd] }, TIMEOUT_MS));
    }),
  list: (p) =>
    withServer(p, ["app-server"], () => {}, async (rpc) => {
      await greetCodex(rpc);
      return list((await rpc.call("thread/list", { cwd: p.cwd, limit: LIST_LIMIT }, TIMEOUT_MS)).data).flatMap((t): ExternalSession[] =>
        text(t.id) && (text(t.name) || text(t.preview))
          ? [{ agent: "codex", claudeSessionId: text(t.id), summary: line(text(t.name) || text(t.preview)), lastModified: new Date(Number(t.updatedAt ?? 0) * 1000).toISOString(), gitBranch: text(obj(t.gitInfo).branch) || null, cwd: text(t.cwd) || p.cwd }]
          : [],
      );
    }),
  history: (p, id) =>
    withServer(p, ["app-server"], () => {}, async (rpc) => {
      await greetCodex(rpc);
      const turns: Json[] = [];
      let cursor: string | null = null;
      do {
        const r: Json = await rpc.call("thread/turns/list", { threadId: id, limit: PAGE, itemsView: "full", ...(cursor ? { cursor } : {}) }, TIMEOUT_MS);
        turns.push(...list(r.data));
        cursor = text(r.nextCursor) || null;
      } while (cursor);
      // They come newest first.
      return turns.reverse().flatMap((t) =>
        list(t.items).flatMap((i): SessionEventBody[] => {
          if (i.type === "agentMessage" && text(i.text)) return [said(text(i.id), text(i.text))];
          const words = i.type === "userMessage" ? list(i.content).map((c) => text(c.text)).filter(Boolean).join("\n") : "";
          return words ? [{ type: "user.message", text: words, uuid: text(i.clientId) || text(i.id) }] : [];
        }),
      );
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
  list: (p) =>
    withServer(p, ["acp"], () => {}, async (rpc) => {
      await rpc.call("initialize", hello, TIMEOUT_MS);
      return list((await rpc.call("session/list", { cwd: p.cwd }, TIMEOUT_MS)).sessions)
        .slice(0, LIST_LIMIT)
        .flatMap((s): ExternalSession[] => (text(s.sessionId) && text(s.title) ? [{ agent: "antigravity", claudeSessionId: text(s.sessionId), summary: line(text(s.title).replace(/^\/plan\s+/, "")), lastModified: text(s.updatedAt) || new Date(0).toISOString(), gitBranch: null, cwd: text(s.cwd) || p.cwd }] : []));
    }),
  history: (p, id) => {
    // Loading a conversation plays it back in pieces; one message goes on until its id or speaker changes.
    const parts: Array<{ who: "user" | "agent"; id: string; text: string }> = [];
    return withServer(p, ["acp"], (_method, params) => {
      const u = obj(params.update);
      const who = u.sessionUpdate === "user_message_chunk" ? "user" : u.sessionUpdate === "agent_message_chunk" ? "agent" : null;
      if (!who) return;
      const last = parts.at(-1);
      const messageId = text(u.messageId) || (last?.who === who ? last.id : `h${parts.length}`);
      if (last?.who === who && last.id === messageId) last.text += text(obj(u.content).text);
      else parts.push({ who, id: messageId, text: text(obj(u.content).text) });
    }, async (rpc) => {
      await rpc.call("initialize", hello, TIMEOUT_MS);
      await rpc.call("session/load", { sessionId: id, cwd: p.cwd, mcpServers: [] }, TIMEOUT_MS);
      return parts.filter((x) => x.text.trim()).map((x): SessionEventBody => (x.who === "user" ? { type: "user.message", text: x.text, uuid: x.id } : said(x.id, x.text)));
    });
  },
};

export const CONVERSATIONS: Record<ProviderId, Conversations> = { codex, antigravity };
