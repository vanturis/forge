// Plays `codex app-server` or `agy acp` for the tests, with the messages recorded from the real programs.
import { createInterface } from "node:readline";
import { appendFileSync } from "node:fs";

const [kind, log] = process.argv.slice(2);
const send = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
const waiting = new Map();
let nextId = 100;
const ask = (method, params) =>
  new Promise((resolve) => {
    const id = nextId++;
    waiting.set(id, resolve);
    send({ jsonrpc: "2.0", id, method, params });
  });
const notify = (method, params) => send({ jsonrpc: "2.0", method, params });
let cancel = null;

async function codexTurn(id, p) {
  const text = p.input[0].text;
  const base = { threadId: "t-1", turnId: "u-1" };
  send({ id, result: { turn: { id: "u-1" } } });
  notify("turn/started", { threadId: "t-1", turn: { id: "u-1" } });
  if (text.includes("HANG")) {
    await new Promise((r) => (cancel = r));
    return notify("turn/completed", { threadId: "t-1", turn: { id: "u-1", status: "interrupted", error: null } });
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
  notify("thread/tokenUsage/updated", { ...base, tokenUsage: { total: { inputTokens: 100, cachedInputTokens: 60, outputTokens: 5 }, last: { totalTokens: 105 }, modelContextWindow: 1000 } });
  notify("turn/completed", { threadId: "t-1", turn: { id: "u-1", status: "completed", error: null } });
}

async function acpTurn(id, p) {
  const update = (u) => notify("session/update", { sessionId: "s-1", update: u });
  if (p.prompt[0].text.includes("HANG")) {
    await new Promise((r) => (cancel = r));
    return send({ jsonrpc: "2.0", id, result: { stopReason: "cancelled" } });
  }
  const file = `${process.cwd()}/a.ts`;
  const write = { toolCallId: "w-1", name: "write_file", kind: "edit", title: "File a.ts", rawInput: { Path: file, Content: "neu" }, locations: [{ path: file }] };
  update({ sessionUpdate: "tool_call", status: "in_progress", ...write });
  const diffs = [{ type: "diff", path: file, oldText: "alt", newText: "neu" }, ...(p.prompt[0].text.includes("MEHR") ? [{ type: "diff", path: file, oldText: "x", newText: "y" }, { type: "diff", path: "/etc/hosts", oldText: "a", newText: "b" }] : [])];
  const answer = await ask("session/request_permission", { sessionId: "s-1", toolCall: { ...write, status: "pending", content: diffs }, options: [{ optionId: "allow", kind: "allow_once" }, { optionId: "deny", kind: "reject_once" }] });
  update({ sessionUpdate: "tool_call_update", ...write, status: answer.outcome.optionId === "allow" ? "completed" : "failed" });
  const run = { toolCallId: "r-1", name: "run_command", kind: "execute", title: "git --version", rawInput: { CommandLine: "git --version" } };
  update({ sessionUpdate: "tool_call", status: "in_progress", ...run });
  update({ sessionUpdate: "tool_call_update", ...run, status: "completed", rawOutput: { output: "git 2", exit_code: 0 } });
  update({ sessionUpdate: "agent_message_chunk", messageId: "step-5", content: { type: "text", text: "Fer" } });
  update({ sessionUpdate: "agent_message_chunk", messageId: "step-5", content: { type: "text", text: `tig ${answer.outcome.optionId}` } });
  update({ sessionUpdate: "session_info_update", title: "Neuer Titel" });
  update({ sessionUpdate: "usage_update", used: 50, size: 200 });
  send({ jsonrpc: "2.0", id, result: { stopReason: "end_turn", usage: { inputTokens: 10, outputTokens: 3, cachedReadTokens: 7 } } });
}

createInterface({ input: process.stdin }).on("line", (line) => {
  const m = JSON.parse(line);
  if (log) appendFileSync(log, `${JSON.stringify({ method: m.method, params: m.params })}\n`);
  if (!m.method) return waiting.get(m.id)?.(m.result);
  const result = (r) => send({ jsonrpc: "2.0", id: m.id, result: r });
  switch (m.method) {
    case "initialize":
      return result(kind === "acp" ? { protocolVersion: 1, agentCapabilities: { sessionCapabilities: { resume: {} } } } : {});
    case "thread/start":
    case "thread/resume":
      return result({ thread: { id: "t-1" }, model: m.params.model ?? "gpt-x" });
    case "turn/start":
      return void codexTurn(m.id, m.params);
    case "turn/steer":
      return result({});
    case "turn/interrupt":
      result({});
      return cancel?.();
    case "session/new":
      return result({ sessionId: "s-1", configOptions: [{ id: "model", currentValue: "gemini-x" }] });
    case "session/resume":
      // Played back before the answer; the chat has it already.
      notify("session/update", { sessionId: "s-1", update: { sessionUpdate: "agent_message_chunk", messageId: "old", content: { type: "text", text: "schon da" } } });
      return result({});
    case "session/set_config_option":
      return result({});
    case "session/prompt":
      return void acpTurn(m.id, m.params);
    case "session/cancel":
      return cancel?.();
  }
});
