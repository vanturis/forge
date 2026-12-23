import type { SessionEvent, SessionEventBody, SessionQuestion } from "@forge/protocol";

export const QUESTION_EVENT_TYPES = ["user.message", "message.edited", "assistant.text"] as const satisfies readonly SessionEventBody["type"][];

const MAX_CHARS = 300;

const excerpt = (text: string) => text.slice(0, MAX_CHARS * 2).replace(/\s+/g, " ").trim().slice(0, MAX_CHARS);

/** What the user asked in a session, oldest first, each with the last text of its answer. Messages FORGE sent do not count. */
export function sessionQuestions(events: SessionEvent[]): SessionQuestion[] {
  let list: SessionQuestion[] = [];
  for (const { seq, body } of events) {
    if (body.type === "message.edited") {
      // An edited prompt took everything after it with it.
      const from = body.fromSeq;
      list = list.filter((q) => q.seq < from);
    } else if (body.type === "user.message") {
      if (body.source !== "auto") list.push({ seq, text: excerpt(body.text), answer: null });
    } else if (body.type === "assistant.text" && !body.parentToolUseId && body.text.trim()) {
      const last = list.at(-1);
      if (last) last.answer = excerpt(body.text);
    }
  }
  return list;
}
