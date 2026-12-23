import path from "node:path";
import type { ProviderStepKind } from "@forge/protocol";
import { obj, text, type LineReader, type ProviderAdapter, type ProviderEvent } from "./types.js";

/**
 * Session-only rules (never saved). Deny rules are the only thing that holds: `--mode plan` still
 * edited files when tested (agy 1.6.3). Commands stay off for writing jobs too, nobody could approve them.
 */
const DENY_ACTIONS = ["command(*)", "mcp(*)", "execute_url(*)"];
const READ_ONLY = { allowNonWorkspaceAccess: false, permissions: { deny: ["write_file(*)", ...DENY_ACTIONS] } };
const WRITE_INSIDE = { allowNonWorkspaceAccess: false, permissions: { deny: DENY_ACTIONS } };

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
        out.push({ type: "text", text: [...answers.values()].map((a) => a.trim()).filter(Boolean).join("\n\n") });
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
      out.push({ type: "end", ok: result.status === "SUCCESS", answer: text(result.response).trim() || null });
    }
    return out;
  };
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
  parseModels: (stdout) =>
    stdout.split(/\r?\n/).flatMap((l) => {
      const [value, label] = l.split("\t");
      return value && label ? [{ value: value.trim(), label: label.trim() }] : [];
    }),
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
