import type { Session, SessionEvent, SessionEventBody } from "@forge/protocol";
import { EventFold } from "@/lib/event-fold";

type ToolUse = Extract<SessionEventBody, { type: "tool.use" }>;

export type RunState = "running" | "done" | "failed" | "stopped";

/** One subagent of a session, for the panel beside the chat (AgentPanel). */
export interface AgentRun {
  toolUseId: string;
  title: string;
  type: string | null;
  state: RunState;
  /** ms; start, last sign of life */
  startedAt: number;
  lastAt: number;
  calls: number;
  /** latest tool call, for the line that says what it does */
  lastUse: ToolUse | null;
  /** one-line progress the subagent wrote itself */
  summary: string | null;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const isAgentCall = (name: string) => name === "Agent" || name === "Task";
const parentOf = (b: SessionEventBody) => ("parentToolUseId" in b ? (b.parentToolUseId ?? null) : null);

type Runs = Map<string, AgentRun>;

function addEvent(runs: Runs, e: SessionEvent) {
  const b = e.body;
  const at = Date.parse(e.ts);
  const owner = parentOf(b);
  const parent = owner ? runs.get(owner) : undefined;
  if (parent) {
    parent.lastAt = at;
    if (b.type === "tool.use") {
      parent.calls++;
      parent.lastUse = b;
    }
  }
  if (b.type === "tool.use" && isAgentCall(b.name)) {
    runs.set(b.toolUseId, { toolUseId: b.toolUseId, title: str(b.input.description) || str(b.input.subagent_type) || b.name, type: str(b.input.subagent_type) || null, state: "running", startedAt: at, lastAt: at, calls: 0, lastUse: null, summary: null });
  } else if (b.type === "tool.result") {
    const run = runs.get(b.toolUseId);
    // A subagent in the background answers its call at once with a launch notice; its end comes as background.task.
    if (run && !(b.content.text.startsWith("Async agent launched") && !b.isError)) {
      run.state = b.isError ? "failed" : "done";
      run.lastAt = at;
    }
  } else if (b.type === "background.task" && b.toolUseId) {
    const run = runs.get(b.toolUseId);
    if (run) {
      run.state = b.state === "started" ? "running" : b.state === "failed" ? "failed" : b.state === "stopped" ? "stopped" : "done";
      run.lastAt = at;
    }
  }
}

/** The subagents in the events, kept from call to call (EventFold). */
export const agentRunFold = () => new EventFold<Runs>(() => new Map(), addEvent);

/** Every subagent the loaded events and the running session know, in the order they started. */
export function agentRuns(events: readonly SessionEvent[], session: Pick<Session, "live" | "subagents" | "background"> | null, now: number, fold = agentRunFold()): AgentRun[] {
  // Copies: what the running session adds below must not stay in the fold.
  const runs: Runs = new Map([...fold.over(events)].map(([id, run]) => [id, { ...run }]));
  const live = session?.live ? [...session.subagents, ...session.background.filter((b) => b.taskType === "local_agent")] : [];
  const alive = new Set<string>();
  for (const l of live) {
    if (!l.toolUseId) continue;
    alive.add(l.toolUseId);
    const at = Date.parse(l.startedAt) || now;
    // Its start may lie on an older page that is not loaded.
    const run = runs.get(l.toolUseId) ?? { toolUseId: l.toolUseId, title: l.description, type: "agentType" in l ? l.agentType : null, state: "running" as const, startedAt: at, lastAt: at, calls: "toolUses" in l ? l.toolUses : 0, lastUse: null, summary: null };
    run.summary = l.summary;
    run.state = "running";
    runs.set(l.toolUseId, run);
  }
  for (const run of runs.values()) if (run.state === "running" && !session?.live && !alive.has(run.toolUseId)) run.state = "stopped";
  return [...runs.values()];
}

/** Working ones first, each group with the latest change on top. */
export function sortRuns(runs: readonly AgentRun[]): AgentRun[] {
  return [...runs].sort((a, b) => Number(b.state === "running") - Number(a.state === "running") || b.lastAt - a.lastAt);
}

/** A subagent silent for this long gives its place to one that does something. */
const QUIET_MS = 10_000;

/**
 * Which subagents the panel shows open by itself. Whoever is on screen keeps the place while it works, so
 * nothing jumps under the reader; a finished or quiet one makes room for a busier one, in the same place.
 */
export function pickStage(shown: readonly string[], runs: readonly AgentRun[], now: number, places: number): string[] {
  const byId = new Map(runs.map((r) => [r.toolUseId, r]));
  const stage = shown.filter((id) => byId.has(id)).slice(0, places);
  const waiting = sortRuns(runs).filter((r) => !stage.includes(r.toolUseId));
  while (stage.length < places && waiting.length) stage.push(waiting.shift()!.toolUseId);
  for (let i = 0; i < stage.length; i++) {
    const run = byId.get(stage[i]!)!;
    const next = waiting[0];
    if (!next || next.state !== "running") break;
    const quiet = run.state !== "running" || (now - run.lastAt > QUIET_MS && now - next.lastAt < QUIET_MS);
    if (quiet) stage[i] = waiting.shift()!.toolUseId;
  }
  return stage;
}
