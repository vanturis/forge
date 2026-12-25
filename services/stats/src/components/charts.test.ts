import { describe, expect, it } from "vitest";
import { percentSquares } from "./charts";

describe("field of 100 squares", () => {
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  it("always fills up, and shows whoever is there at all", () => {
    for (const counts of [[1, 1, 1], [997, 1, 1, 1], [48, 0, 0, 0], [7, 5, 3, 2]]) {
      const out = percentSquares(counts);
      expect(sum(out)).toBe(100);
      counts.forEach((n, i) => expect(out[i]! > 0).toBe(n > 0));
    }
  });
  it("stays empty without installations", () => {
    expect(percentSquares([0, 0])).toEqual([]);
  });
});
