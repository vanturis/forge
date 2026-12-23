import { describe, expect, it } from "vitest";
import type { SessionEvent, SessionEventBody } from "@forge/protocol";
import { sessionQuestions } from "../src/sessions/session-questions.js";

const events = (...bodies: SessionEventBody[]): SessionEvent[] => bodies.map((body, i) => ({ seq: i + 1, sessionId: "s", ts: "", body }));
const user = (text: string, source?: "auto" | "remote"): SessionEventBody => ({ type: "user.message", text, ...(source ? { source } : {}) });
const answer = (text: string, parentToolUseId: string | null = null): SessionEventBody => ({ type: "assistant.text", messageId: "m", index: 0, text, parentToolUseId });

describe("sessionQuestions", () => {
  it("pairs each question with the last text of its answer, without subagents and FORGE's own messages", () => {
    const list = sessionQuestions(events(user("Baue\n den  Warenkorb"), answer("Ich schaue."), answer("Subagent", "t1"), answer("Fertig."), user("weiter", "auto"), answer("Jetzt wirklich."), user("Vom Handy", "remote")));
    expect(list).toEqual([
      { seq: 1, text: "Baue den Warenkorb", answer: "Jetzt wirklich." },
      { seq: 7, text: "Vom Handy", answer: null },
    ]);
  });

  it("drops what an edited prompt replaced and shortens long texts", () => {
    const list = sessionQuestions(events(user("Eins"), answer("A"), user("Zwei"), answer("B"), { type: "message.edited", fromSeq: 3 }, user("x".repeat(5000))));
    expect(list.map((q) => q.seq)).toEqual([1, 6]);
    expect(list[1]!.text).toHaveLength(300);
  });
});
