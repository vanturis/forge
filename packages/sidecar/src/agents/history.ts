import type { SessionEvent } from "@forge/protocol";
import { tr } from "../i18n/index.js";

/** Newest first; what no longer fits is left out. About 40,000 tokens. */
const MAX_CHARS = 120_000;
const MAX_INPUT = 300;

/** Event types the replay is made of. */
export const HISTORY_TYPES = ["user.message", "message.edited", "assistant.text", "tool.use", "files.rewound"] as const;

/**
 * The conversation so far as text, from FORGE's own timeline, for a program that cannot go back to that
 * point by itself: it then starts anew and reads this first. `except` is the message about to be sent.
 */
export function replayText(events: SessionEvent[], except: string | null): string | null {
  const m = tr().core.providers;
  const edits = events.flatMap((e) => (e.body.type === "message.edited" ? [{ from: e.body.fromSeq, at: e.seq }] : []));
  const parts = events.flatMap((e): string[] => {
    // An edited message took everything after it with it.
    if (edits.some((x) => e.seq >= x.from && e.seq < x.at)) return [];
    const b = e.body;
    if (b.type === "user.message") return b.uuid && b.uuid === except ? [] : [`${m.replayUser}\n${b.text}`];
    if (b.type === "assistant.text") return b.parentToolUseId ? [] : [`${m.replayYou}\n${b.text}`];
    if (b.type === "tool.use") return b.parentToolUseId ? [] : [`${m.replayTool(b.name)} ${JSON.stringify(b.input).slice(0, MAX_INPUT)}`];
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
  return `${m.replayIntro(kept.length < parts.length)}\n\n${kept.reverse().join("\n\n")}\n\n${m.replayEnd}`;
}
