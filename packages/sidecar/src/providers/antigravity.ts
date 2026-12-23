import path from "node:path";
import type { ProviderModel, ProviderStepKind } from "@forge/protocol";
import { runUsage, obj, text, type LineReader, type ProviderAccount, type ProviderAdapter, type ProviderEvent } from "./types.js";

/**
 * Session-only rules (never saved). Deny rules are the only thing that holds: `--mode plan` still
 * edited files when tested (agy 1.6.3). Commands stay off for writing jobs too, nobody could approve them.
 */
const DENY_ACTIONS = ["command(*)", "mcp(*)", "execute_url(*)"];
const READ_ONLY = { allowNonWorkspaceAccess: false, permissions: { deny: ["write_file(*)", ...DENY_ACTIONS] } };
const WRITE_INSIDE = { allowNonWorkspaceAccess: false, permissions: { deny: DENY_ACTIONS } };

const MINUTES: Record<string, number> = { "5h": 300, daily: 1440, weekly: 10_080 };

const STEP_KINDS: Record<string, ProviderStepKind> = {
  read_file: "read",
  list_dir: "read",
  list_directory: "read",
  grep_search: "read",
  find_by_name: "read",
  view_file: "read",
  edit_file: "edit",
  write_file: "edit",
  run_command: "command",
  search_web: "web",
  read_url: "web",
  read_url_content: "web",
  generate_image: "image",
  invoke_subagent: "agent",
};
const PARAMETERS = ["Path", "CommandLine", "Query", "query", "Url", "url", "Pattern", "DirectoryPath", "AbsolutePath"];

function stepDetail(step: Record<string, unknown>): { kind: ProviderStepKind; detail: string } {
  const name = text(step.tool_name);
  if (name === "invoke_subagent") {
    const subs = obj(step.subagent_info).subagents;
    const sub = obj(Array.isArray(subs) ? subs[0] : null);
    return text(sub.type_name) === "image-generator" ? { kind: "image", detail: text(sub.role) } : { kind: "agent", detail: text(sub.role) || text(sub.type_name) };
  }
  const params = obj(obj(step.tool_info).parameters);
  const detail = PARAMETERS.map((k) => text(params[k])).find(Boolean) ?? "";
  const kind = STEP_KINDS[name];
  return kind ? { kind, detail } : { kind: "tool", detail: detail ? `${name}: ${detail}` : name };
}

function reader(): LineReader {
  let thread = false;
  /** answers per step: several can come before the turn ends */
  const answers = new Map<number, string>();
  return (line) => {
    const out: ProviderEvent[] = [];
    if (!thread && text(line.conversation_id)) {
      thread = true;
      out.push({ type: "thread", id: text(line.conversation_id) });
    }
    if (line.event === "step_update") {
      const step = obj(line.step_update);
      const index = typeof step.step_index === "number" ? step.step_index : -1;
      if (step.step_type === "agent_response" && text(step.text_delta)) {
        answers.set(index, (answers.get(index) ?? "") + text(step.text_delta));
        // Which one is the answer shows only at the end: until then each is something it says on the way.
        out.push({ type: "step", id: `say-${index}`, kind: "say", detail: answers.get(index)!.trim() });
      } else if (step.step_type === "error_message") {
        // Carries no text; the reason (usually "No capacity available") is only in the tool's log.
        out.push({ type: "step", id: String(index), kind: "retry", detail: "" });
      } else if (text(step.tool_name)) {
        const { kind, detail } = stepDetail(step);
        const failed = step.state === "ERROR";
        out.push({ type: "step", id: String(index), kind, detail, ...(failed ? { failed } : {}) });
        if (kind === "edit" && step.state === "DONE" && detail) out.push({ type: "file", path: detail });
        if (failed && /denied|permission/i.test(text(obj(obj(step.tool_info).error).message))) out.push({ type: "denied", what: detail || text(step.tool_name) });
      }
    } else if (line.event === "result") {
      const result = obj(line.result);
      const denied = Array.isArray(result.denied_actions) ? result.denied_actions : [];
      // Steps name what was refused more exactly; this only fills in when no step did.
      if (denied.length) out.push(...denied.map((d): ProviderEvent => ({ type: "denied", what: text(obj(d).display_name) || text(obj(d).action) })));
      const error = text(result.error) || text(obj(result.error).message);
      if (error) out.push({ type: "error", message: error });
      out.push({ type: "end", ok: result.status === "SUCCESS", answer: ([...answers.values()].at(-1) ?? text(result.response)).trim() || null, usage: runUsage(result.usage, { cacheRead: "cache_read_tokens" }, false) });
    }
    return out;
  };
}

const EFFORTS = ["low", "medium", "high", "xhigh"];

/** `agy models` lists every level as a model of its own ("gemini-helium-high"); here it is one model with levels. */
export function antigravityModels(stdout: string): ProviderModel[] {
  const models = new Map<string, ProviderModel>();
  for (const line of stdout.split(/\r?\n/)) {
    const [value, label] = line.split("\t").map((x) => x.trim());
    if (!value || !label) continue;
    const level = EFFORTS.find((e) => value.endsWith(`-${e}`));
    const base = level ? value.slice(0, -level.length - 1) : value;
    const m = models.get(base) ?? { value: base, label: level ? label.replace(/\s*\([^)]*\)$/, "") : label, efforts: [], defaultEffort: null };
    if (level) m.efforts = EFFORTS.filter((e) => e === level || m.efforts.includes(e));
    models.set(base, m);
  }
  return [...models.values()];
}

/** `agy usage --json`: the quota per group of models. It does not name the plan. */
export function antigravityWindows(stdout: string): ProviderAccount["windows"] {
  const groups = obj(obj(obj(JSON.parse(stdout)).command).data).groups;
  return (Array.isArray(groups) ? groups : []).map(obj).flatMap((g) =>
    (Array.isArray(g.buckets) ? g.buckets : []).map(obj).flatMap((b) =>
      typeof b.remaining_fraction === "number"
        ? [{ minutes: MINUTES[text(b.window)] ?? null, scope: text(g.name).replace(/ Models$/, "") || null, utilization: (1 - b.remaining_fraction) * 100, resetsAt: text(b.reset_time) || null }]
        : [],
    ),
  );
}

export const antigravity: ProviderAdapter = {
  id: "antigravity",
  program: "agy",
  candidates: (home, platform, env) =>
    platform === "win32" ? [path.join(env.LOCALAPPDATA ?? path.join(home, "AppData", "Local"), "agy", "bin", "agy.exe")] : [path.join(home, ".local", "bin", "agy")],
  // Official installers (https://antigravity.google/docs/install?tab=cli).
  install: (platform) =>
    platform === "win32"
      ? { command: "powershell.exe", args: ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", "irm https://antigravity.google/cli/install.ps1 | iex"] }
      : { command: "/bin/bash", args: ["-c", "curl -fsSL https://antigravity.google/cli/install.sh | bash"] },
  loginArgs: ["login"],
  logoutArgs: ["logout"],
  statusArgs: ["login", "--status"],
  modelArgs: ["models"],
  parseModels: antigravityModels,
  updateArgs: ["update"],
  account: async (tool) => {
    const [usage, status] = await Promise.all([tool.ask(["usage", "--json"]), tool.ask(["login", "--status"])]);
    if (usage.code !== 0) throw new Error(`agy usage: ${usage.code ?? "?"}`);
    return { plan: null, account: /\S+@[^\s)]+/.exec(status.stdout)?.[0]?.replace(/[.,]$/, "") ?? null, windows: antigravityWindows(usage.stdout) };
  },
  run: (job, { logFile }) => ({
    args: [
      "--log-file",
      logFile,
      // Without it the tool attaches to a shared server that would go on working after FORGE stopped the run.
      "--no-server",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--mode",
      "accept-edits",
      "--settings",
      JSON.stringify(job.write ? WRITE_INSIDE : READ_ONLY),
      ...(job.model ? ["--model", job.model] : []),
      ...(job.effort ? ["--effort", job.effort] : []),
      ...(job.threadId ? ["--conversation", job.threadId] : []),
      "-p",
      "",
    ],
    input: `${JSON.stringify({ event: "user", message: { content: job.prompt } })}\n`,
  }),
  reader,
  imageDir: (threadId, home) => path.join(home, ".gemini", "antigravity-cli", "brain", threadId),
  /** "…: No capacity available for model x on the server: UNAVAILABLE (code 503)…" of the last attempt that failed */
  reason: (log) => {
    const last = [...log.matchAll(/attempt \d+ failed \((.+)/g)].at(-1)?.[1];
    return last ? (/HTTP \d+\): (.+?)(?: on the server)?(?:: [A-Z_]+ \(code|$)/.exec(last)?.[1] ?? last).slice(0, 300) : null;
  },
  needsLogin: (stderr) => /authentication required|not signed in/i.test(stderr),
};
