// Plays `codex app-server` or `agy acp` for the tests, with the messages recorded from the real programs.
import { createInterface } from "node:readline";
import { appendFileSync } from "node:fs";

const [kind, log] = process.argv.slice(2);
if (kind === "agy-remote") {
  appendFileSync(log, "I1 [remote-control-1-v2] Connection status: Connected\n");
  setInterval(() => {}, 1000);
}
const send = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
const waiting = new Map();
let nextId = 100;
const ask = (method, params) =>
  new Promise((resolve) => {
    const id = nextId++;
    asking++;
    waiting.set(id, (r) => (asking--, resolve(r)));
    send({ jsonrpc: "2.0", id, method, params });
  });
const notify = (method, params) => send({ jsonrpc: "2.0", method, params });
let cancel = null;
let begun = false;
/** the prompt Antigravity works on: a further one takes its turn over, but not while an approval is open */
let running = null;
let asking = 0;
/** a command that outlived its turn */
let background = null;
/** FORGE's tools, as the program was told to reach them */
let mcp = null;
let calls = 0;
const mcpCall = async (method, params) => {
  const r = await fetch(mcp.url, { method: "POST", headers: { "content-type": "application/json", ...mcp.headers }, body: JSON.stringify({ jsonrpc: "2.0", id: ++calls, method, params }) });
  return (await r.json()).result;
};
/** "TOOL name {json}" in a message calls that tool */
const wanted = (text) => {
  const m = /TOOL (\w+) (\{.*\})/.exec(text);
  return m && { name: m[1], args: JSON.parse(m[2]) };
};

async function codexTurn(id, p) {
  const { text } = p.input.find((i) => i.type === "text");
  const base = { threadId: "t-1", turnId: "u-1" };
  // As the real one: it names the turn first and takes no stop until it has begun.
  send({ id, result: { turn: { id: "u-1" } } });
  await new Promise((r) => setTimeout(r, 40));
  begun = true;
  notify("turn/started", { threadId: "t-1", turn: { id: "u-1" } });
  notify("item/started", { ...base, item: { type: "userMessage", id: "um-1", clientId: p.clientUserMessageId ?? null, content: [{ type: "text", text }] } });
  if (text.includes("HANG")) {
    await new Promise((r) => (cancel = r));
    return notify("turn/completed", { threadId: "t-1", turn: { id: "u-1", status: "interrupted", error: null } });
  }
  const tool = wanted(text);
  if (tool) {
    const item = { type: "mcpToolCall", id: "i-1", server: "forge", tool: tool.name, arguments: tool.args };
    notify("item/started", { ...base, item: { ...item, status: "inProgress" } });
    const r = await mcpCall("tools/call", { name: tool.name, arguments: tool.args, _meta: { callId: "i-1" } });
    notify("item/completed", { ...base, item: { ...item, status: "completed", result: r } });
    notify("item/completed", { ...base, item: { type: "agentMessage", id: "m-3", text: `${r.isError ? "error" : "ok"}: ${r.content[0].text}` } });
    return notify("turn/completed", { threadId: "t-1", turn: { id: "u-1", status: "completed", error: null } });
  }
  if (text.includes("DAUER")) {
    const item = { type: "commandExecution", id: "x-7", command: "pnpm dev", processId: null, durationMs: null };
    background = { ...base, item };
    notify("item/started", { ...base, item: { ...item, status: "inProgress" } });
    await ask("item/commandExecution/requestApproval", { ...base, itemId: "x-7", command: "pnpm dev", commandActions: [{ type: "unknown" }], reason: null });
    notify("item/commandExecution/outputDelta", { ...base, itemId: "x-7", delta: "bereit\n" });
    notify("item/completed", { ...base, item: { type: "agentMessage", id: "m-7", text: "läuft" } });
    return notify("turn/completed", { threadId: "t-1", turn: { id: "u-1", status: "completed", error: null } });
  }
  if (text.includes("ENDE") && background) {
    const { item } = background;
    background = null;
    notify("item/completed", { ...base, item: { ...item, status: "completed", aggregatedOutput: "bereit\n", exitCode: 0, durationMs: 1200 } });
    return notify("turn/completed", { threadId: "t-1", turn: { id: "u-1", status: "completed", error: null } });
  }
  if (text.includes("LIMIT")) {
    notify("error", { ...base, willRetry: false, error: { message: "You've hit your usage limit.", codexErrorInfo: "usageLimitExceeded" } });
    return notify("turn/completed", { threadId: "t-1", turn: { id: "u-1", status: "failed", error: { message: "You've hit your usage limit.", codexErrorInfo: "usageLimitExceeded" } } });
  }
  if (text.includes("HELFER")) {
    const child = { threadId: "t-5", turnId: "u-5" };
    notify("item/started", { ...base, item: { type: "subAgentActivity", id: "sub-1", kind: "started", agentThreadId: "t-5", agentPath: "/root/git_version", model: "gpt-x" } });
    notify("item/started", { ...child, item: { type: "commandExecution", id: "x-5", command: "git --version", status: "inProgress" } });
    notify("item/completed", { ...child, item: { type: "commandExecution", id: "x-5", command: "git --version", status: "completed", aggregatedOutput: "git 2", exitCode: 0 } });
    notify("item/completed", { ...child, item: { type: "agentMessage", id: "m-5", text: "Version 2" } });
    notify("item/started", { ...base, item: { type: "subAgentActivity", id: "done-1", kind: "completed", agentThreadId: "t-5", agentPath: "/root/git_version" } });
    return notify("turn/completed", { threadId: "t-1", turn: { id: "u-1", status: "completed", error: null } });
  }
  notify("item/started", { ...base, item: { type: "agentMessage", id: "m-1", text: "" } });
  notify("item/agentMessage/delta", { ...base, itemId: "m-1", delta: "Ich " });
  notify("item/agentMessage/delta", { ...base, itemId: "m-1", delta: "ändere." });
  notify("item/completed", { ...base, item: { type: "agentMessage", id: "m-1", text: "Ich ändere." } });
  const change = { type: "fileChange", id: "c-1", changes: [{ path: `${process.cwd()}/a.ts`, kind: { type: "update", move_path: null }, diff: "@@ -1,2 +1,2 @@\n eins\n-zwei\n+drei\n" }] };
  notify("item/started", { ...base, item: { ...change, status: "inProgress" } });
  const edit = await ask("item/fileChange/requestApproval", { ...base, itemId: "c-1", reason: null });
  notify("item/completed", { ...base, item: { ...change, status: edit.decision === "accept" ? "completed" : "declined" } });
  const command = '"C:\\\\Windows\\\\powershell.exe" -Command "npm publish"';
  notify("item/started", { ...base, item: { type: "commandExecution", id: "x-1", command, status: "inProgress" } });
  const run = await ask("item/commandExecution/requestApproval", { ...base, itemId: "x-1", command, commandActions: [{ type: "read" }, { type: text.includes("LESEN") ? "search" : "unknown" }], reason: null });
  notify("item/completed", { ...base, item: { type: "commandExecution", id: "x-1", command, status: run.decision === "accept" ? "completed" : "declined", aggregatedOutput: "ok", exitCode: run.decision === "accept" ? 0 : null } });
  // A helper's thread is none of this chat's business.
  notify("item/completed", { threadId: "t-2", item: { type: "agentMessage", id: "m-9", text: "fremd" } });
  notify("item/completed", { ...base, item: { type: "agentMessage", id: "m-2", text: `${edit.decision} ${run.decision}` } });
  notify("thread/tokenUsage/updated", { ...base, tokenUsage: { total: { inputTokens: 100, cachedInputTokens: 60, outputTokens: 5 }, last: { totalTokens: 105, outputTokens: 5 }, modelContextWindow: 1000 } });
  notify("turn/completed", { threadId: "t-1", turn: { id: "u-1", status: "completed", error: null } });
}

async function acpTurn(turn, p) {
  const update = (u) => notify("session/update", { sessionId: "s-1", update: u });
  if (p.prompt[0].text.includes("HANG")) {
    await new Promise((r) => (cancel = r));
    return send({ jsonrpc: "2.0", id: turn.id, result: { stopReason: "cancelled" } });
  }
  if (p.prompt[0].text.includes("LANGE")) {
    if (p.prompt[0].text.includes("FRAGE")) {
      const run = { toolCallId: "q-1", name: "run_command", kind: "execute", title: "x", rawInput: { CommandLine: "npm publish" } };
      await ask("session/request_permission", { sessionId: "s-1", toolCall: { ...run, status: "pending" }, options: [{ optionId: "allow", kind: "allow_once" }, { optionId: "deny", kind: "reject_once" }] });
    }
    const more = await new Promise((r) => (turn.take = r));
    update({ sessionUpdate: "agent_message_chunk", messageId: "step-7", content: { type: "text", text: `auch ${more}` } });
    return send({ jsonrpc: "2.0", id: turn.id, result: { stopReason: "end_turn", usage: { inputTokens: 1, outputTokens: 2, cachedReadTokens: 0 } } });
  }
  if (p.prompt[0].text.includes("UNGEFRAGT")) {
    const run = { toolCallId: "z-1", name: "run_command", kind: "execute", title: "x", rawInput: { CommandLine: "npm publish" } };
    update({ sessionUpdate: "tool_call", status: "in_progress", ...run });
    update({ sessionUpdate: "tool_call_update", ...run, status: "completed", rawOutput: { output: "ok", exit_code: 0 } });
    return send({ jsonrpc: "2.0", id: turn.id, result: { stopReason: "end_turn" } });
  }
  const tool = wanted(p.prompt[0].text);
  if (tool) {
    // It looks the tool up in a file of its own before it asks for the call.
    const look = { toolCallId: "l-1", name: "read_file", kind: "read", title: "x", rawInput: { Path: "C:/u/.gemini/antigravity-cli/mcp/forge/x.json" } };
    update({ sessionUpdate: "tool_call", status: "in_progress", ...look });
    update({ sessionUpdate: "tool_call_update", ...look, status: "completed" });
    const call = { toolCallId: "k-1", name: "call_mcp_tool", kind: "execute", title: "x", rawInput: { ServerName: "forge", ToolName: tool.name, Arguments: tool.args } };
    update({ sessionUpdate: "tool_call", status: "in_progress", ...call });
    const may = await ask("session/request_permission", { sessionId: "s-1", toolCall: { ...call, status: "pending" }, options: [{ optionId: "allow", kind: "allow_once" }, { optionId: "deny", kind: "reject_once" }] });
    const r = may.outcome.optionId === "allow" ? await mcpCall("tools/call", { name: tool.name, arguments: tool.args }) : { isError: true, content: [{ text: "denied" }] };
    update({ sessionUpdate: "tool_call_update", ...call, status: "completed", rawOutput: r.content[0].text });
    update({ sessionUpdate: "agent_message_chunk", messageId: "step-9", content: { type: "text", text: `${r.isError ? "error" : "ok"}: ${r.content[0].text}` } });
    return send({ jsonrpc: "2.0", id: turn.id, result: { stopReason: "end_turn" } });
  }
  if (p.prompt[0].text.includes("HELFER")) {
    const start = { toolCallId: "sub-1", name: "invoke_subagent", kind: "other", rawInput: { Prompt: "Lies die Version", Role: "Prüfer", TypeName: "self" } };
    update({ sessionUpdate: "tool_call", status: "in_progress", ...start });
    update({ sessionUpdate: "tool_call_update", status: "completed", ...start });
    const step = { toolCallId: "2a54c633-9e60-4180-8c7b-6c56002f48af:call_1", name: "run_command", kind: "execute", rawInput: { CommandLine: "git --version" } };
    update({ sessionUpdate: "tool_call", status: "in_progress", ...step });
    update({ sessionUpdate: "tool_call_update", status: "completed", ...step, rawOutput: { output: "git 2", exit_code: 0 } });
    return send({ jsonrpc: "2.0", id: turn.id, result: { stopReason: "end_turn" } });
  }
  const file = `${process.cwd()}/a.ts`;
  const write = { toolCallId: "w-1", name: "write_file", kind: "edit", title: "File a.ts", rawInput: { Path: file, Content: "neu" }, locations: [{ path: file }] };
  update({ sessionUpdate: "tool_call", status: "in_progress", ...write });
  const diffs = [{ type: "diff", path: file, oldText: "alt", newText: "neu" }, ...(p.prompt[0].text.includes("MEHR") ? [{ type: "diff", path: file, oldText: "x", newText: "y" }, { type: "diff", path: "/etc/hosts", oldText: "a", newText: "b" }] : [])];
  const answer = await ask("session/request_permission", { sessionId: "s-1", toolCall: { ...write, status: "pending", content: diffs }, options: [{ optionId: "allow", kind: "allow_once" }, { optionId: "deny", kind: "reject_once" }] });
  // The model needs a while for what comes next; the reason of a refusal reaches it in that time.
  if (answer.outcome.optionId === "deny") await new Promise((r) => setTimeout(r, 60));
  update({ sessionUpdate: "tool_call_update", ...write, status: answer.outcome.optionId === "allow" ? "completed" : "failed" });
  const run = { toolCallId: "r-1", name: "run_command", kind: "execute", title: "git --version", rawInput: { CommandLine: "git --version" } };
  update({ sessionUpdate: "tool_call", status: "in_progress", ...run });
  update({ sessionUpdate: "tool_call_update", ...run, status: "completed", rawOutput: { output: "git 2", exit_code: 0 } });
  update({ sessionUpdate: "agent_message_chunk", messageId: "step-5", content: { type: "text", text: "Fer" } });
  update({ sessionUpdate: "agent_message_chunk", messageId: "step-5", content: { type: "text", text: `tig ${answer.outcome.optionId}` } });
  update({ sessionUpdate: "session_info_update", title: "Neuer Titel" });
  update({ sessionUpdate: "usage_update", used: 50, size: 200 });
  send({ jsonrpc: "2.0", id: turn.id, result: { stopReason: "end_turn", usage: { inputTokens: 10, outputTokens: 3, cachedReadTokens: 7 } } });
}

createInterface({ input: process.stdin }).on("line", (line) => {
  const m = JSON.parse(line);
  if (log) appendFileSync(log, `${JSON.stringify({ method: m.method, params: m.params })}\n`);
  if (!m.method) return waiting.get(m.id)?.(m.result);
  const result = (r) => send({ jsonrpc: "2.0", id: m.id, result: r });
  switch (m.method) {
    case "initialize":
      return result(kind === "acp" ? { protocolVersion: 1, agentInfo: { version: process.env.FAKE_AGY ?? "1.6.4" }, agentCapabilities: { sessionCapabilities: { resume: {} } } } : {});
    case "thread/start":
    case "thread/resume": {
      const s = m.params.config?.mcp_servers?.forge;
      mcp = s && { url: s.url, headers: s.http_headers };
      return result({ thread: { id: "t-1" }, model: m.params.model ?? "gpt-x" });
    }
    case "remoteControl/enable": {
      const status = process.env.FAKE_MFA ? "errored" : "connected";
      result({ status: "connecting", serverName: "pc", installationId: "i", environmentId: null });
      notify("remoteControl/status/changed", { status, serverName: "pc", installationId: "i", environmentId: process.env.FAKE_MFA ? null : "e-1" });
      if (process.env.FAKE_MFA) process.stderr.write('WARN enrollment failed: HTTP 403 Forbidden, body: {"detail":"Multi-factor authentication required"}\n');
      return;
    }
    case "remoteControl/disable":
    case "thread/settings/update":
    case "thread/unsubscribe":
    case "thread/name/set":
    case "thread/archive":
    case "thread/unarchive":
    case "thread/backgroundTerminals/clean":
      return result({});
    case "thread/backgroundTerminals/list":
      return result({ data: background ? [{ itemId: "x-7", processId: "21869", command: "pnpm dev" }] : [], nextCursor: null });
    case "thread/backgroundTerminals/terminate": {
      const { item, ...at } = background;
      background = null;
      result({ terminated: true });
      return notify("item/completed", { ...at, item: { ...item, status: "failed", aggregatedOutput: "bereit\n", exitCode: -1, durationMs: 900 } });
    }
    case "remoteControl/pairing/start":
      return result({ pairingCode: "lang", manualPairingCode: "ABCD-1234", environmentId: "e-1", expiresAt: 1798060000 });
    case "thread/turns/list":
      return result({ data: [{ id: "u-2", items: [{ type: "userMessage", clientId: "zwei" }, { type: "userMessage", clientId: "dazu" }] }, { id: "u-1", items: [{ type: "userMessage", clientId: "eins" }] }], nextCursor: null });
    case "thread/fork":
      return result({ thread: { id: m.params.ephemeral ? "side-1" : "t-1" }, model: "gpt-x" });
    case "skills/list":
      return result({ data: [{ skills: [{ name: "pdf", path: "/s/pdf/SKILL.md", description: "PDFs", enabled: true }, { name: "aus", path: "/x", enabled: false }] }] });
    case "thread/compact/start":
    case "review/start":
      result({ turn: { id: "u-1" } });
      if (m.method === "thread/compact/start") notify("item/completed", { threadId: "t-1", item: { type: "contextCompaction", id: "k" } });
      return notify("turn/completed", { threadId: "t-1", turn: { id: "u-1", status: "completed", error: null } });
    case "session/fork":
      return result({ sessionId: "side-1" });
    case "session/close":
      return result({});
    case "turn/start":
      begun = false;
      if (m.params.threadId === "side-1") {
        result({ turn: { id: "u-9" } });
        notify("item/completed", { threadId: "side-1", item: { type: "agentMessage", id: "m-9", text: "nebenbei" } });
        return notify("turn/completed", { threadId: "side-1", turn: { id: "u-9", status: "completed" } });
      }
      return void codexTurn(m.id, m.params);
    case "turn/steer":
      return result({});
    case "turn/interrupt":
      if (!begun) return send({ id: m.id, error: { code: -32600, message: "no active turn to interrupt" } });
      result({});
      return cancel?.();
    case "session/new":
      mcp = m.params.mcpServers[0] && { url: m.params.mcpServers[0].url, headers: Object.fromEntries(m.params.mcpServers[0].headers.map((h) => [h.name, h.value])) };
      return result({ sessionId: "s-1", configOptions: [{ id: "model", currentValue: "gemini-x" }] });
    case "session/resume":
      // Played back before the answer; the chat has it already.
      notify("session/update", { sessionId: "s-1", update: { sessionUpdate: "agent_message_chunk", messageId: "old", content: { type: "text", text: "schon da" } } });
      return result({});
    case "session/set_config_option":
      return result({});
    case "session/prompt":
      if (m.params.sessionId === "side-1") {
        notify("session/update", { sessionId: "side-1", update: { sessionUpdate: "agent_message_chunk", messageId: "x", content: { type: "text", text: "nebenbei" } } });
        return result({ stopReason: "end_turn" });
      }
      if (m.params.prompt[0].text === "/compact") return result({ stopReason: "end_turn" });
      if (running) {
        if (asking) return send({ jsonrpc: "2.0", id: m.id, error: { code: -32603, message: "Can't add this prompt: the running prompt is waiting for a permission" } });
        send({ jsonrpc: "2.0", id: running.id, result: { stopReason: "end_turn", usage: { inputTokens: 10, outputTokens: 20, cachedReadTokens: 0 } } });
        running.id = m.id;
        return running.take?.(m.params.prompt.at(-1).text);
      }
      running = { id: m.id };
      return void acpTurn(running, m.params).finally(() => (running = null));
    case "session/cancel":
      return cancel?.();
  }
});
