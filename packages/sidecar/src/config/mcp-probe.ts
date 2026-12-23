import { spawn } from "node:child_process";
import type { McpServer, McpServerConfig } from "@forge/protocol";
import { GROUP_SPAWN, killTree, onFinished } from "../util/proc.js";

const TIMEOUT_MS = 15_000;
const HELLO = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "forge", version: "1" } } };

type Status = Pick<McpServer, "status" | "statusText">;
const failed = (statusText: string): Status => ({ status: "failed", statusText: statusText.trim().slice(0, 300) });

/**
 * Whether a server answers, for programs that do not say it themselves: greets it the way a client does
 * and hangs up. Starts a local server for that moment, as the program will.
 */
export async function probeMcp(c: McpServerConfig, cwd: string, env: Record<string, string>, timeoutMs = TIMEOUT_MS): Promise<Status> {
  return c.transport === "stdio" ? probeProgram(c, cwd, env, timeoutMs) : probeAddress(c, timeoutMs);
}

async function probeAddress(c: McpServerConfig, timeoutMs: number): Promise<Status> {
  try {
    const r = await fetch(c.target, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...c.headers },
      body: JSON.stringify(HELLO),
      signal: AbortSignal.timeout(timeoutMs),
    });
    void r.body?.cancel().catch(() => {});
    if (r.status === 401 || r.status === 403) return { status: "needs_auth", statusText: "" };
    return r.ok ? { status: "connected", statusText: "" } : failed(`HTTP ${r.status}`);
  } catch (e) {
    const cause = e instanceof Error ? (e.cause as Error | undefined) : undefined;
    return failed(cause?.message || (e instanceof Error ? e.message : String(e)));
  }
}

function probeProgram(c: McpServerConfig, cwd: string, env: Record<string, string>, timeoutMs: number): Promise<Status> {
  return new Promise((resolve) => {
    // npx, pnpm and the like are .cmd files on Windows, which only a shell starts.
    const windows = process.platform === "win32";
    const child = windows
      ? spawn(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", `"${[c.target, ...c.args].map(quote).join(" ")}"`], { cwd, env: { ...env, ...c.env }, windowsHide: true, windowsVerbatimArguments: true, stdio: "pipe" })
      : spawn(c.target, c.args, { cwd, env: { ...env, ...c.env }, stdio: "pipe", ...GROUP_SPAWN });
    let stderr = "";
    let out = "";
    let over = false;
    const done = (s: Status) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      killTree(child);
      resolve(s);
    };
    const timer = setTimeout(() => done(failed(stderr || "timeout")), timeoutMs);
    child.stdout.on("data", (d: Buffer) => {
      out += d.toString("utf8");
      if (/"serverInfo"|"result"/.test(out)) done({ status: "connected", statusText: "" });
      else if (out.length > 1_000_000) done(failed("?"));
    });
    child.stderr.on("data", (d: Buffer) => (stderr = (stderr + d.toString("utf8")).slice(-2000)));
    for (const s of [child.stdin, child.stdout, child.stderr]) s.on("error", () => {});
    child.on("error", (e) => done(failed(e.message)));
    onFinished(child, (code) => done(failed(stderr || `exit ${code ?? "?"}`)));
    child.stdin.write(`${JSON.stringify(HELLO)}\n`);
  });
}

/** For cmd.exe: quoted as a whole, with the characters it would act on taken literally. */
const quote = (a: string) => (/^[\w@./\\:=+-]+$/.test(a) ? a : `"${a.replace(/"/g, '\\"').replace(/%/g, "^%")}"`);
