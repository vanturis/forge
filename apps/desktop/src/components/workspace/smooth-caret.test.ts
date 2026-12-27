import { describe, expect, it } from "vitest";
import { attachCaret, caretAnchor, follow } from "./smooth-caret";

describe("caretAnchor", () => {
  it("reads the place from the letter behind the caret, at the end of a line from the one before it", () => {
    expect(caretAnchor("abc", 1)).toEqual({ index: 1, side: "left" });
    expect(caretAnchor("abc", 3)).toEqual({ index: 2, side: "right" });
    expect(caretAnchor("ab\ncd", 2)).toEqual({ index: 1, side: "right" });
    expect(caretAnchor("ab\ncd", 3)).toEqual({ index: 3, side: "left" });
  });

  it("finds empty lines", () => {
    expect(caretAnchor("", 0)).toEqual({ index: 0, side: "left" });
    expect(caretAnchor("a\n", 2)).toEqual({ index: 2, side: "left" });
    expect(caretAnchor("a\n\nb", 2)).toEqual({ index: 2, side: "left" });
  });
});

describe("follow", () => {
  it("comes nearer all the time, never goes past and arrives soon", () => {
    let x = 0;
    let frames = 0;
    while (x !== 8) {
      const next = follow(x, 8, 1000 / 60);
      expect(next).toBeGreaterThan(x);
      expect(next).toBeLessThanOrEqual(8);
      x = next;
      frames++;
    }
    expect(frames * (1000 / 60)).toBeLessThan(110);
  });
});

describe("attachCaret", () => {
  it("leaves the browser's caret where places cannot be read", () => {
    const field = document.createElement("textarea");
    const copy = document.createElement("div");
    const caret = document.createElement("span");
    document.body.append(field, copy, caret);
    const own = attachCaret({ field, copy, caret, mirror: () => null });
    field.focus();
    field.value = "a";
    own.update();
    expect(caret.hidden).toBe(true);
    expect(field.style.caretColor).toBe("");
    own.detach();
  });
});
