import { describe, expect, it } from "vitest";
import { pixelShares } from "./pixel-bar";

const count = (cells: number[], part: number) => cells.filter((c) => c === part).length;

describe("bar of squares", () => {
  it("gives every part as many squares as its share", () => {
    const cells = pixelShares([25, 75], 40, 4);
    expect(cells).toHaveLength(160);
    expect(count(cells, 0)).toBe(40);
    expect(count(cells, 1)).toBe(120);
  });
  it("keeps a tiny share visible and an empty one away", () => {
    const cells = pixelShares([1, 0, 99_999], 40, 4);
    expect(count(cells, 0)).toBe(2);
    expect(count(cells, 1)).toBe(0);
    expect(count(cells, 2)).toBe(158);
  });
  it("is the last part alone without any value", () => {
    expect(new Set(pixelShares([0, 0], 10, 2))).toEqual(new Set([1]));
  });
});
