import { describe, expect, it } from "vitest";
import { FIRE_ROWS, VoiceFire, voiceFuel } from "./voice-fire";

/** the same numbers in every run */
const seeded = () => {
  let s = 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const height = (f: VoiceFire) => {
  let top = 0;
  for (let up = 0; up <= FIRE_ROWS; up++) for (let x = 0; x < f.cols; x++) if (f.at(x, up) > 0.05) top = up;
  return top;
};

describe("voice as fuel", () => {
  it("is nothing without a microphone or in a quiet room", () => {
    expect(Math.max(...voiceFuel(null, 20))).toBe(0);
    expect(Math.max(...voiceFuel(new Uint8Array(64).fill(40), 20))).toBe(0);
  });
  it("puts the low tones in the middle", () => {
    const low = new Uint8Array(64);
    low.fill(230, 0, 6);
    const fuel = voiceFuel(low, 41);
    expect(fuel[20]).toBeGreaterThan(0.5);
    expect(fuel[0]).toBe(0);
  });
});

describe("fire", () => {
  it("catches in the middle and spreads", () => {
    const f = new VoiceFire(60, seeded());
    const quiet = new Float32Array(60);
    f.step(quiet);
    expect(f.at(30, 0)).toBeGreaterThan(0);
    expect(f.at(12, 0)).toBe(0);
    for (let i = 0; i < 12; i++) f.step(quiet);
    expect(f.at(12, 0)).toBeGreaterThan(0);
    // The round corners of the composer stay free.
    expect(f.at(0, 0)).toBe(0);
    expect(f.at(59, 0)).toBe(0);
  });
  it("burns higher the louder the voice", () => {
    const quiet = new VoiceFire(60, seeded());
    const loud = new VoiceFire(60, seeded());
    for (let i = 0; i < 60; i++) {
      quiet.step(new Float32Array(60));
      loud.step(new Float32Array(60).fill(0.9));
    }
    expect(height(loud)).toBeGreaterThan(height(quiet) + 5);
  });
  it("burns out when the voice is gone", () => {
    const f = new VoiceFire(60, seeded());
    for (let i = 0; i < 30; i++) f.step(new Float32Array(60).fill(1));
    expect(f.burning).toBe(true);
    for (let i = 0; i < 80; i++) f.step(null);
    expect(f.burning).toBe(false);
  });
});
