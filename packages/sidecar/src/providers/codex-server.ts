import { JsonRpc, type Json } from "../agents/json-rpc.js";
import type { ToolAccess } from "./types.js";

const TIMEOUT_MS = 20_000;

/** Says who is calling, which `codex app-server` wants before anything else. Going back to a message counts as experimental there. */
export async function greetCodex(rpc: Pick<JsonRpc, "call" | "notify">) {
  await rpc.call("initialize", { clientInfo: { name: "forge", title: "FORGE", version: "1" }, capabilities: { experimentalApi: true } }, TIMEOUT_MS);
  rpc.notify("initialized");
}

/** Asks `codex app-server` (the interface of OpenAI's own editor extensions) and ends it again. */
export async function askCodexServer(tool: Pick<ToolAccess, "path" | "env" | "home">, methods: readonly string[]): Promise<Json[]> {
  const rpc = new JsonRpc({ program: tool.path, args: ["app-server"], cwd: tool.home, env: tool.env, onNotify: () => {}, onRequest: () => Promise.reject(new Error("not supported")), onExit: () => {} });
  try {
    await greetCodex(rpc);
    return await Promise.all(methods.map((m) => rpc.call(m, {}, TIMEOUT_MS)));
  } finally {
    rpc.kill();
  }
}
