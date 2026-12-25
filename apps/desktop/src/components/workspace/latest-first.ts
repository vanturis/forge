import { useState } from "react";
import type { Session } from "@forge/protocol";

export type LiveAgent = Session["subagents"][number] | Session["background"][number];
const signOf = (a: LiveAgent) => `${a.summary ?? ""}|${"lastTool" in a ? (a.lastTool ?? "") : ""}|${"toolUses" in a ? a.toolUses : (a.tokens ?? "")}`;

/** When each running task last reported something new, by task id; the ones that just changed come first. */
export function useLatestFirst<T extends LiveAgent>(tasks: readonly T[]): T[] {
  const [seen, setSeen] = useState<ReadonlyMap<string, { sign: string; tick: number }>>(new Map());
  if (tasks.some((a) => seen.get(a.taskId)?.sign !== signOf(a))) {
    const tick = Math.max(0, ...[...seen.values()].map((x) => x.tick)) + 1;
    setSeen(new Map(tasks.map((a) => [a.taskId, seen.get(a.taskId)?.sign === signOf(a) ? seen.get(a.taskId)! : { sign: signOf(a), tick: seen.has(a.taskId) ? tick : 0 }])));
  }
  return [...tasks].sort((a, b) => (seen.get(b.taskId)?.tick ?? 0) - (seen.get(a.taskId)?.tick ?? 0));
}
