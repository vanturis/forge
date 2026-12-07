import type { SessionEvent } from "@forge/protocol";
import { Normalizer } from "../claude/normalize.js";
import { redact } from "../policy/redact.js";

/**
 * Seqs of events read back from a subagent's transcript. They never reach the database; negative so
 * they cannot be taken for stored events (images, forks and edits look events up by seq).
 */
const FIRST_SEQ = -1_000_000;

/**
 * A subagent's transcript as timeline events of its Agent call, the way they would have arrived live.
 * The task prompt stays out: the thread shows it from the Agent call's input.
 */
export function subagentEvents(sessionId: string, messages: readonly unknown[], toolUseId: string): SessionEvent[] {
  const n = new Normalizer();
  const ts = new Date().toISOString();
  const out: SessionEvent[] = [];
  for (const raw of messages) {
    const m = raw as Record<string, unknown>;
    // Messages of the subagent carry its Agent call already; a transcript without it still belongs to that call.
    const msg = m.parent_tool_use_id ? m : { ...m, parent_tool_use_id: toolUseId };
    for (const body of n.normalize(msg)) {
      if (body.type !== "assistant.text" && body.type !== "tool.use" && body.type !== "tool.result" && body.type !== "assistant.thinking") continue;
      out.push({ seq: FIRST_SEQ + out.length, sessionId, ts, body: redact(body) });
    }
  }
  return out;
}
