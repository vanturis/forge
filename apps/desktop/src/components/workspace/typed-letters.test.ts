import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { freshAfter, useFreshText, withFresh, type FreshText } from "./typed-letters";

const type = (steps: string[]) => steps.slice(1).reduce<FreshText[]>((fresh, next, i) => freshAfter(steps[i]!, next, fresh, i + 1), []);
const places = (fresh: FreshText[]) => fresh.map((f) => [f.start, f.end]);

describe("freshAfter", () => {
  it("knows each typed letter, also in the middle of the text", () => {
    expect(places(type(["", "H", "Ha"]))).toEqual([[0, 1], [1, 2]]);
    // "!" at the end, then an "l" further ahead: the "!" moves along
    expect(places(type(["Halo", "Halo!", "Hallo!"]))).toEqual([[3, 4], [5, 6]]);
  });

  it("forgets what is deleted and leaves out blanks", () => {
    expect(type(["", "H", ""])).toEqual([]);
    expect(places(type(["", "H", "Ha", "H"]))).toEqual([[0, 1]]);
    expect(places(type(["", "H", "H "]))).toEqual([[0, 1]]);
  });

  it("does not animate another draft, a long paste or the second half of an emoji", () => {
    expect(type(["Erster", "Zweiter Text"])).toEqual([]);
    expect(type(["", "x".repeat(500)])).toEqual([]);
    expect(type(["a", "a\u0301"])).toEqual([]);
    expect(type(["\u{1f600}", "\u{1f601}"])).toEqual([]);
    expect(places(type(["", "Eingefügter Satz"]))).toEqual([[0, 16]]);
  });

  it("leaves marked words alone", () => {
    const fresh = type(["Codex", "Codex!"]);
    expect(withFresh([{ start: 0, end: 5 }], fresh)).toEqual([{ start: 0, end: 5 }, fresh[0]]);
    expect(withFresh([{ start: 0, end: 6 }], fresh)).toEqual([{ start: 0, end: 6 }]);
  });
});

describe("useFreshText", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("lets letters go once they are there, and starts over in another draft", () => {
    const { result, rerender } = renderHook(({ text, key }) => useFreshText(text, key), { initialProps: { text: "", key: "a" } });
    rerender({ text: "H", key: "a" });
    expect(places(result.current)).toEqual([[0, 1]]);
    act(() => void vi.advanceTimersByTime(300));
    expect(result.current).toEqual([]);
    rerender({ text: "Entwurf", key: "b" });
    expect(result.current).toEqual([]);
  });
});
