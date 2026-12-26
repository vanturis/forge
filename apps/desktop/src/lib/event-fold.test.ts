import { describe, expect, it } from "vitest";
import type { SessionEvent } from "@forge/protocol";
import { EventFold } from "./event-fold";

const ev = (seq: number): SessionEvent => ({ seq, sessionId: "s", ts: "2026-10-10T12:00:00.000Z", body: { type: "user.message", text: `m${seq}` } });

describe("EventFold", () => {
  it("only adds what is new, and starts over when an older page comes in front", () => {
    let added = 0;
    const fold = new EventFold<number[]>(
      () => [],
      (s, e) => {
        added++;
        s.push(e.seq);
      },
    );
    const events = [ev(4), ev(5)];
    expect(fold.over(events)).toEqual([4, 5]);
    expect(fold.over([...events, ev(6)])).toEqual([4, 5, 6]);
    expect(added).toBe(3);
    expect(fold.over([ev(3), ...events, ev(6)])).toEqual([3, 4, 5, 6]);
    expect(added).toBe(7);
  });
});
