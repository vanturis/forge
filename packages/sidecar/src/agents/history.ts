import { AGENT_NAMES, type AgentId, type SessionEvent } from "@forge/protocol";
import { tr } from "../i18n/index.js";

/** Newest first; what no longer fits is left out. About 40,000 tokens. */
const MAX_CHARS = 120_000;
const MAX_INPUT = 300;

/** Event types the replay is made of. */
export const HISTORY_TYPES = ["user.message", "message.edited", "assistant.text", "tool.use", "files.rewound", "agent.switched"] as const;

/** The events that still count: an edited message took everything after it with it. */
export function surviving(events: SessionEvent[]): SessionEvent[] {
  const edits = events.flatMap((e) => (e.body.type === "message.edited" ? [{ from: e.body.fromSeq, at: e.seq }] : []));
  return events.filter((e) => !edits.some((x) => e.seq >= x.from && e.seq < x.at));
}

/**
 * The conversation so far as text, from FORGE's own timeline, for a program that cannot go back to that
 * point by itself: it then starts anew and reads this first. `except` is the message about to be sent.
 * With `since` the program knows everything up to that event and only gets what others did after it.
 */
export function replayText(events: SessionEvent[], except: string | null, since: number | null = null): string | null {
  const m = tr().core.providers;
  // Who led when, also where an edit took back the switch: the answers are told apart by name.
  const switches = events.flatMap((e) => (e.body.type === "agent.switched" ? [{ seq: e.seq, from: e.body.from, to: e.body.to }] : []));
  const reader = switches.at(-1)?.to;
  const other = (seq: number): string | null => {
    const lead: AgentId | undefined = switches.findLast((x) => x.seq < seq)?.to ?? switches[0]?.from;
    return lead === reader ? null : AGENT_NAMES[lead!];
  };
  const parts = surviving(events).flatMap((e): string[] => {
    if (since !== null && e.seq <= since) return [];
    const b = e.body;
    const name = other(e.seq);
    if (b.type === "user.message") return b.uuid && b.uuid === except ? [] : [`${m.replayUser}\n${b.text}`];
    if (b.type === "assistant.text") return b.parentToolUseId ? [] : [`${name ? `${name}:` : m.replayYou}\n${b.text}`];
    if (b.type === "tool.use") return b.parentToolUseId ? [] : [`${name ? m.replayToolOf(name, b.name) : m.replayTool(b.name)} ${JSON.stringify(b.input).slice(0, MAX_INPUT)}`];
    if (b.type === "files.rewound") return [m.replayRewound];
    return [];
  });
  if (!parts.length) return null;
  const kept: string[] = [];
  let size = 0;
  for (const p of parts.reverse()) {
    size += p.length;
    if (size > MAX_CHARS && kept.length) break;
    kept.push(p.slice(0, MAX_CHARS));
  }
  const cut = kept.length < parts.length;
  return `${since !== null ? m.replaySince(cut) : switches.length ? m.replaySwitched(cut) : m.replayIntro(cut)}\n\n${kept.reverse().join("\n\n")}\n\n${m.replayEnd}`;
}
