import { describe, expect, it } from "vitest";
import { matchRows } from "./view-morph";

const row = (kind: string, ...keys: string[]) => ({ kind, keys });

describe("matchRows", () => {
  const whole = [row("user", "u1"), row("tool", "t1"), row("tool", "t2"), row("assistant", "a1")];
  const focus = [row("user", "u1"), row("fold", "f-u1", "t1", "t2"), row("assistant", "a1")];

  it("keeps prompts and answers, and sends the tool cards into their line", () => {
    const m = matchRows(whole, focus);
    expect([...m.same]).toEqual([[0, 0], [2, 3]]);
    expect([...m.into]).toEqual([[1, 1], [2, 1]]);
  });

  it("lets the cards come out of the line on the way back", () => {
    const m = matchRows(focus, whole);
    expect([...m.same]).toEqual([[0, 0], [3, 2]]);
    expect([...m.from]).toEqual([[1, 1], [2, 1]]);
  });
});
