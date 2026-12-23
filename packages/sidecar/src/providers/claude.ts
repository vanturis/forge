import { modelTokens } from "../claude/normalize.js";
import { runUsage, type RunUsage, obj, text, type ProviderEvent, type RunAdapter } from "./types.js";

const READING = "Read,Grep,Glob,WebSearch,WebFetch";
/** What a task may run without anyone to ask; the rest is refused and named, as with the other providers. */
const LOOKING = ["Bash(git status:*)", "Bash(git diff:*)", "Bash(git log:*)", "Bash(git show:*)", "WebSearch", "WebFetch"];

const list = (v: unknown) => (Array.isArray(v) ? v : []).map(obj);
const first = (input: Record<string, unknown>, ...keys: string[]) => keys.map((k) => text(input[k])).find(Boolean) ?? "";

function step(name: string, input: Record<string, unknown>): Pick<Extract<ProviderEvent, { type: "step" }>, "kind" | "detail"> {
  switch (name) {
    case "Read":
    case "Grep":
    case "Glob":
      return { kind: "read", detail: first(input, "file_path", "pattern", "path") };
    case "Edit":
    case "MultiEdit":
    case "Write":
    case "NotebookEdit":
      return { kind: "edit", detail: first(input, "file_path", "notebook_path") };
    case "Bash":
    case "PowerShell":
      return { kind: "command", detail: first(input, "command") };
    case "WebSearch":
    case "WebFetch":
      return { kind: "web", detail: first(input, "query", "url") };
    case "Agent":
    case "Task":
      return { kind: "agent", detail: first(input, "description") };
    default:
      return { kind: "tool", detail: name };
  }
}

function usageOf(line: Record<string, unknown>): RunUsage | undefined {
  const usage = runUsage(line.usage, { cacheRead: "cache_read_input_tokens", cacheWrite: "cache_creation_input_tokens" }, false);
  const models = modelTokens(line.modelUsage);
  return usage && (models ? { ...usage, models } : usage);
}

function reader() {
  const steps = new Map<string, Pick<Extract<ProviderEvent, { type: "step" }>, "kind" | "detail">>();
  let said = 0;
  return (line: Record<string, unknown>): ProviderEvent[] => {
    // Steps of its subagents are theirs; the card shows the call that started them.
    if (line.parent_tool_use_id) return [];
    if (line.type === "system" && line.subtype === "init") return [{ type: "thread", id: text(line.session_id) }];
    if (line.type === "system" && line.subtype === "api_retry") return [{ type: "step", id: `retry-${++said}`, kind: "retry", detail: text(line.error) }];
    if (line.type === "assistant")
      return list(obj(line.message).content).flatMap((b): ProviderEvent[] => {
        if (b.type === "text" && text(b.text).trim())
          return [
            { type: "step", id: `say-${++said}`, kind: "say", detail: text(b.text) },
            { type: "text", text: text(b.text) },
          ];
        // Its own list of what is left to do says nothing to others.
        if (b.type !== "tool_use" || b.name === "TodoWrite" || b.name === "ToolSearch") return [];
        const s = step(text(b.name), obj(b.input));
        steps.set(text(b.id), s);
        return [{ type: "step", id: text(b.id), ...s }];
      });
    if (line.type === "user")
      return list(obj(line.message).content).flatMap((b): ProviderEvent[] => {
        const s = b.type === "tool_result" ? steps.get(text(b.tool_use_id)) : undefined;
        if (!s) return [];
        const failed = b.is_error === true;
        return [{ type: "step", id: text(b.tool_use_id), ...s, failed }, ...(s.kind === "edit" && !failed ? [{ type: "file" as const, path: s.detail }] : [])];
      });
    if (line.type === "result") {
      const denied = list(line.permission_denials).map((d): ProviderEvent => {
        const s = step(text(d.tool_name), obj(d.tool_input));
        return { type: "denied", what: s.kind === "tool" ? s.detail : `${text(d.tool_name)}: ${s.detail}` };
      });
      const ok = line.is_error !== true;
      const errors = Array.isArray(line.errors) ? line.errors.map(String).join("\n") : "";
      return [...denied, ...(ok ? [] : [{ type: "error" as const, message: text(line.result) || errors || text(line.subtype) }]), { type: "end", ok, answer: ok ? text(line.result) || null : null, usage: usageOf(line) }];
    }
    return [];
  };
}

/** Claude Code as a helper of a session another provider leads: `claude -p`, with the user's own sign-in. */
export const claude: RunAdapter = {
  id: "claude",
  run: (job) => ({
    args: [
      "-p",
      "--output-format",
      "stream-json",
      "--verbose",
      // FORGE's tools and the user's servers belong to whoever leads.
      "--strict-mcp-config",
      ...(job.write ? ["--permission-mode", "acceptEdits", "--allowedTools", ...LOOKING] : ["--tools", READING, "--allowedTools", READING]),
      ...(job.model ? ["--model", job.model] : []),
      ...(job.effort ? ["--effort", job.effort] : []),
      ...(job.threadId ? ["--resume", job.threadId] : []),
    ],
    input: job.prompt,
  }),
  reader,
  imageDir: () => "",
  needsLogin: (stderr) => /please run \/login|not logged in|invalid api key/i.test(stderr),
};
