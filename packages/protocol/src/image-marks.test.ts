import { describe, expect, it } from "vitest";
import { findImageMarks, renumberImages, withoutImageMarks } from "./image-marks.js";

describe("marks of images in a message", () => {
  it("finds them in both languages, up to the images there are", () => {
    expect(findImageMarks("Hier [Bild #1], there [Image #2] [Bild #3]", 2)).toEqual([
      { start: 5, end: 14, image: 1 },
      { start: 22, end: 32, image: 2 },
    ]);
    expect(findImageMarks("[Bild #0] [Bild 1] Bild #1")).toEqual([]);
  });

  it("gives them new numbers and takes them out with their space", () => {
    expect(renumberImages("a [Bild #1] b [Bild #2] c", (n) => (n === 1 ? null : n - 1))).toBe("a b [Bild #1] c");
    expect(withoutImageMarks("[Bild #1] Der Knopf [Image #2]")).toBe("Der Knopf");
  });
});
