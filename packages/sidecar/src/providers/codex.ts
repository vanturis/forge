import { readFileSync } from "node:fs";
import path from "node:path";
import type { ProviderStepKind } from "@forge/protocol";
import { obj, text, type LineReader, type ProviderAdapter, type ProviderEvent } from "./types.js";

const codexHome = (home: string, env: NodeJS.ProcessEnv) => env.CODEX_HOME || path.join(home, ".codex");

/** The user chose a Windows sandbox in config.toml (e.g. the elevated one); FORGE leaves that choice alone. */
function choseSandbox(home: string, env: NodeJS.ProcessEnv): boolean {
  try {
    const toml = readFileSync(path.join(codexHome(home, env), "config.toml"), "utf8");
    return /^\s*windows\.sandbox\s*=/m.test(toml) || /^\s*\[windows\][^[]*^\s*sandbox\s*=/m.test(toml);
  } catch {
    return false;
  }
}

/** The command itself, without the shell Codex wraps it in ("…powershell.exe" -Command '…', bash -lc "…"). */
export function innerCommand(command: string): string {
  const m = /^(?:"[^"]*"|\S+)\s+(?:-NoProfile\s+)?(?:-Command|-lc|-c)\s+(['"]?)([\s\S]*)\1$/.exec(command.trim());
  const inner = m?.[1] === '"' ? m[2]!.replace(/\\(["\\])/g, "$1") : (m?.[2] ?? command);
  return inner.replace(/\s+/g, " ").trim();
}

function reader(): LineReader {
  const step = (item: Record<string, unknown>, kind: ProviderStepKind, detail: string, failed = false): ProviderEvent => ({ type: "step", id: text(item.id), kind, detail, ...(failed ? { failed } : {}) });
  return (line) => {
    switch (line.type) {
      case "thread.started":
        return [{ type: "thread", id: text(line.thread_id) }];
      case "turn.completed":
        return [{ type: "end", ok: true, answer: null }];
      case "turn.failed":
        return [
          { type: "error", message: text(obj(line.error).message) },
          { type: "end", ok: false, answer: null },
        ];
      case "error":
        return [{ type: "error", message: text(line.message) }];
      case "item.started":
      case "item.updated":
      case "item.completed":
        break;
      default:
        return [];
    }
    const item = obj(line.item);
    const done = line.type === "item.completed";
    const failed = item.status === "failed";
    switch (item.type) {
      case "agent_message":
        // The commentary on the way is no answer; the final one replaces it.
        return done ? [{ type: "text", text: text(item.text) }] : [];
      case "command_execution":
        return [step(item, "command", innerCommand(text(item.command)), failed)];
      case "file_change": {
        const paths = (Array.isArray(item.changes) ? item.changes : []).map((c) => text(obj(c).path)).filter(Boolean);
        return [step(item, "edit", paths.join(", "), failed), ...(done && !failed ? paths.map((p): ProviderEvent => ({ type: "file", path: p })) : [])];
      }
      case "web_search":
        return [step(item, "web", text(item.query))];
      case "mcp_tool_call":
        return [step(item, "tool", `${text(item.server)}/${text(item.tool)}`, failed)];
      case "tool_call":
        // "exec" only wraps the command or patch that comes as an item of its own.
        return item.tool === "image_generation" ? [step(item, "image", "")] : [];
      default:
        return [];
    }
  };
}

export const codex: ProviderAdapter = {
  id: "codex",
  program: "codex",
  candidates: (home, platform, env) =>
    platform === "win32"
      ? [path.join(env.LOCALAPPDATA ?? path.join(home, "AppData", "Local"), "Programs", "OpenAI", "Codex", "bin", "codex.exe")]
      : [path.join(home, ".local", "bin", "codex"), "/opt/homebrew/bin/codex", "/usr/local/bin/codex"],
  // Official installers (https://github.com/openai/codex).
  install: (platform) => ({
    ...(platform === "win32"
      ? { command: "powershell.exe", args: ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", "irm https://chatgpt.com/codex/install.ps1 | iex"] }
      : { command: "/bin/bash", args: ["-c", "curl -fsSL https://chatgpt.com/codex/install.sh | sh"] }),
    env: { CODEX_NON_INTERACTIVE: "1" },
  }),
  loginArgs: ["login"],
  logoutArgs: ["logout"],
  statusArgs: ["login", "status"],
  modelArgs: ["debug", "models"],
  parseModels: (stdout) => {
    try {
      const models = obj(JSON.parse(stdout)).models;
      return (Array.isArray(models) ? models : []).map(obj).flatMap((m) => (text(m.slug) && m.visibility === "list" ? [{ value: text(m.slug), label: text(m.display_name) || text(m.slug) }] : []));
    } catch {
      return [];
    }
  },
  run: (job, { platform, home, cwd, env }) => ({
    args: [
      "exec",
      "--json",
      "--color",
      "never",
      "--skip-git-repo-check",
      "--sandbox",
      job.write ? "workspace-write" : "read-only",
      // Nobody can answer a question here, and with the default Codex refuses every command, also reading.
      // The sandbox stays on: "never" only means that nothing gets out of it by asking.
      "-c",
      'approval_policy="never"',
      // Without a sandbox chosen, Codex on Windows treats workspace-write as read-only. This one needs no administrator.
      ...(platform === "win32" && !choseSandbox(home, env) ? ["-c", 'windows.sandbox="unelevated"'] : []),
      ...(job.model ? ["--model", job.model] : []),
      ...job.references.map((r) => `--image=${r}`),
      "--cd",
      cwd,
      ...(job.threadId ? ["resume", job.threadId] : []),
      "-",
    ],
    input: job.image ? `$imagegen ${job.prompt}` : job.prompt,
  }),
  reader,
  imageDir: (threadId, home, env) => path.join(codexHome(home, env), "generated_images", threadId),
  needsLogin: (stderr) => /not logged in/i.test(stderr),
};
