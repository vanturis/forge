import { readFileSync } from "node:fs";
import path from "node:path";
import type { ProviderStepKind } from "@forge/protocol";
import { parseVersion } from "../claude/update.js";
import { askCodexServer } from "./codex-server.js";
import { runUsage, obj, text, type LineReader, type ProviderAccount, type ProviderAdapter, type ProviderEvent } from "./types.js";

export const codexHome = (home: string, env: NodeJS.ProcessEnv) => env.CODEX_HOME || path.join(home, ".codex");

/** The user chose a Windows sandbox in config.toml (e.g. the elevated one); FORGE leaves that choice alone. */
function choseSandbox(home: string, env: NodeJS.ProcessEnv): boolean {
  try {
    const toml = readFileSync(path.join(codexHome(home, env), "config.toml"), "utf8");
    return /^\s*windows\.sandbox\s*=/m.test(toml) || /^\s*\[windows\][^[]*^\s*sandbox\s*=/m.test(toml);
  } catch {
    return false;
  }
}

/** Without a sandbox chosen, Codex on Windows treats workspace-write as read-only. This one needs no administrator. */
export const sandboxArgs = (platform: NodeJS.Platform, home: string, env: NodeJS.ProcessEnv) => (platform === "win32" && !choseSandbox(home, env) ? ["-c", 'windows.sandbox="unelevated"'] : []);

export const subagentArgs = (effort: string | null) => (effort ? ["-c", `agents.default_subagent_reasoning_effort="${effort}"`] : []);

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
        return [{ type: "end", ok: true, answer: null, usage: runUsage(line.usage, { cacheRead: "cached_input_tokens", cacheWrite: "cache_write_input_tokens" }, true) }];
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
        if (!done) return [];
        return item.phase === "commentary" ? [step(item, "say", text(item.text))] : [{ type: "text", text: text(item.text) }];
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

/** The answers of account/read and account/rateLimits/read. */
export function codexAccount(account: Record<string, unknown>, limits: Record<string, unknown>): ProviderAccount {
  const who = obj(account.account);
  const main = obj(limits.rateLimits);
  const byId = Object.values(obj(limits.rateLimitsByLimitId)).map(obj);
  const windows = (byId.length ? byId : [main]).flatMap((l) =>
    [l.primary, l.secondary].map(obj).flatMap((w) =>
      typeof w.usedPercent === "number"
        ? [
            {
              minutes: typeof w.windowDurationMins === "number" ? w.windowDurationMins : null,
              scope: text(l.limitName) || null,
              utilization: w.usedPercent,
              resetsAt: typeof w.resetsAt === "number" ? new Date(w.resetsAt * 1000).toISOString() : null,
            },
          ]
        : [],
    ),
  );
  const plan = text(who.planType) || text(main.planType);
  return { plan: plan && plan !== "unknown" ? plan.charAt(0).toUpperCase() + plan.slice(1) : null, account: text(who.email) || null, windows };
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
  signedInByKey: (answer) => /api key/i.test(answer),
  modelArgs: ["debug", "models"],
  updateArgs: ["update"],
  latest: {
    args: ["doctor", "--json"],
    parse: (stdout) => {
      try {
        const status = obj(obj(obj(JSON.parse(stdout.slice(stdout.indexOf("{")))).checks)["updates.status"]);
        return parseVersion(text(obj(status.details)["latest version"]));
      } catch {
        return null;
      }
    },
  },
  parseModels: (stdout) => {
    try {
      const models = obj(JSON.parse(stdout)).models;
      return (Array.isArray(models) ? models : []).map(obj).flatMap((m) => (text(m.slug) && m.visibility === "list" ? [
              {
                value: text(m.slug),
                label: text(m.display_name) || text(m.slug),
                efforts: (Array.isArray(m.supported_reasoning_levels) ? m.supported_reasoning_levels : []).map((l) => text(l) || text(obj(l).effort)).filter(Boolean),
                defaultEffort: text(m.default_reasoning_level) || null,
                ...(Array.isArray(m.additional_speed_tiers) && m.additional_speed_tiers.includes("fast") ? { fast: true } : {}),
              },
            ] : []));
    } catch {
      return [];
    }
  },
  account: async (tool) => {
    const [account, limits] = await askCodexServer(tool, ["account/read", "account/rateLimits/read"]);
    return codexAccount(account!, limits!);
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
      ...sandboxArgs(platform, home, env),
      ...subagentArgs(job.subagentEffort),
      ...(job.model ? ["--model", job.model] : []),
      ...(job.effort ? ["-c", `model_reasoning_effort="${job.effort}"`] : []),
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
