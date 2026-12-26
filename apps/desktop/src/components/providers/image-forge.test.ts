import { describe, expect, it } from "vitest";
import { gridOf, heatOf } from "./image-forge";

describe("the field of an image being made", () => {
  it("has square squares in every format", () => {
    expect(gridOf(1)).toEqual({ cols: 60, rows: 60 });
    expect(gridOf(16 / 9)).toEqual({ cols: 60, rows: 34 });
    expect(gridOf(9 / 16)).toEqual({ cols: 34, rows: 60 });
  });

  it("stays dark at the edge, glows inside and moves", () => {
    const { cols, rows } = gridOf(16 / 9);
    const picture = (time: number) => Array.from({ length: cols * rows }, (_, i) => heatOf(i % cols, Math.floor(i / cols), cols, rows, time));
    for (const time of [0, 7, 31]) {
      const lit = picture(time).filter((h) => h >= 0).length / (cols * rows);
      expect(lit).toBeGreaterThan(0.15);
      expect(lit).toBeLessThan(0.95);
    }
    expect(picture(1)).not.toEqual(picture(2));
  });
});
