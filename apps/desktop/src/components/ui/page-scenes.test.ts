import { describe, expect, it } from "vitest";
import { arrange, skyAt } from "./page-scenes";

const PIECES = [["a", 60], ["b", 40], ["c", 50]] as const;

describe("pictures of the pages", () => {
  it("places every piece once from the right, and leaves out what finds no room", () => {
    const wide = arrange(400, PIECES);
    expect(wide.a! + 60).toBe(397);
    expect(wide.b! + 40).toBeLessThan(wide.a!);
    expect(wide.c! + 50).toBeLessThan(wide.b!);
    expect(wide.c!).toBeGreaterThanOrEqual(0);
    expect(Object.keys(arrange(110, PIECES))).toEqual(["a", "b"]);
  });

  it("is dark at night, bright at noon, and has a sky for every hour", () => {
    expect(skyAt(23).light).toBeLessThan(skyAt(12).light / 2);
    for (let h = 0; h < 24; h += 0.25) expect(skyAt(h).top.every(Number.isFinite)).toBe(true);
  });
});
