import { describe, expect, it } from "vitest";
import { pickGlow } from "./pixel-pick";

const COLS = 50;
const ROWS = 9;
const row = (y: number, flare?: number) => Array.from({ length: COLS }, (_, x) => pickGlow(x, y, COLS, ROWS, flare));
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("background of the choice", () => {
  it("rests at the bottom and leaves the words alone", () => {
    expect(sum(row(0))).toBe(0);
    expect(sum(row(ROWS - 1))).toBeGreaterThan(sum(row(4)));
  });
  it("catches fire from the left", () => {
    const half = row(ROWS - 1, 0.3);
    expect(sum(half.slice(0, 20))).toBeGreaterThan(0);
    expect(sum(half.slice(40))).toBe(0);
  });
  it("gathers around the icon of a wide row", () => {
    const at = (x: number) => pickGlow(x, ROWS - 1, COLS, ROWS, 1, "left");
    expect(at(1)).toBeGreaterThan(at(12));
    expect(at(30)).toBe(0);
  });
  it("ends exactly where it rests", () => {
    expect(row(6, 1)).toEqual(row(6));
  });
});
