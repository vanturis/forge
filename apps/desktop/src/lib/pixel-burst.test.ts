import { afterEach, describe, expect, it } from "vitest";
import { PIXEL, pixelAt, prepareShatter, shatterPixels, sparkPixels } from "./pixel-burst";

afterEach(() => document.body.replaceChildren());

describe("pixel burst", () => {
  it("covers a thing with pixels in the color of the topmost patch", () => {
    const px = shatterPixels({ left: 0, top: 0, width: 60, height: 12 }, ["grey"], [{ left: 0, top: 0, right: 30, bottom: 12, color: "blue", cover: 1 }, { left: 0, top: 0, right: 12, bottom: 12, color: "red", cover: 1 }], () => 0.5);
    expect(px).toHaveLength(20);
    expect(px.filter((p) => p.color === "red")).toHaveLength(4);
    expect(px.filter((p) => p.color === "blue")).toHaveLength(6);
  });

  it("thins out big things", () => {
    expect(shatterPixels({ left: 0, top: 0, width: 1200, height: 900 }, ["grey"], []).length).toBeLessThan(4000);
  });

  it("holds still, flies, shrinks and is gone", () => {
    const p = { x: 10, y: 10, vx: 100, vy: 0, wait: 0.1, life: 1, color: "red" };
    expect(pixelAt(p, 0.05)).toEqual({ x: 10, y: 10, size: PIXEL });
    expect(pixelAt(p, 0.6)!.y).toBeGreaterThan(100);
    expect(pixelAt(p, 1.05)!.size).toBe(2);
    expect(pixelAt(p, 1.2)).toBeNull();
  });

  it("throws sparks upwards", () => {
    expect(sparkPixels(0, 0).every((p) => p.vy < 0)).toBe(true);
  });

  it("hides what breaks and leaves others alone", () => {
    document.body.innerHTML = '<p data-thing="session:a">a</p><p data-thing="session:b">b</p>';
    prepareShatter("session:a")();
    const [a, b] = document.querySelectorAll("p");
    expect(a!.style.visibility).toBe("hidden");
    expect(b!.style.visibility).toBe("");
    prepareShatter(null)();
  });
});
