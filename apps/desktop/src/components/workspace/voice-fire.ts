/** The fire on the composer while someone speaks: pixels that climb, cool and drift, fed by the voice. */

/** Edge of one square, in CSS px. */
export const FIRE_PX = 4;
/** Squares of room above the edge of the composer. */
export const FIRE_ROWS = 26;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** Squares at both ends without fire: there the composer is round, and squares beside a curve hang in the air. */
const CORNER = 5;
/** Squares over which the flames grow from the corner to full height. */
const RISE = 16;

const reach = (x: number, cols: number) => clamp((Math.min(x, cols - 1 - x) - CORNER + 1) / RISE) ** 0.7;

/** From smoke-dark red to white heat; the darkest let the chat behind them through. */
const FLAME: Array<[color: string, alpha: number]> = [
  ["#5a1d0c", 0.35],
  ["#7c2a0c", 0.6],
  ["#a83c0c", 0.8],
  ["#d65310", 0.92],
  ["#f97316", 1],
  ["#fb9a3c", 1],
  ["#ffc46b", 1],
  ["#ffe6a8", 1],
  ["#fffaf0", 1],
];

/** What the voice feeds into each column (0 to 1): low tones in the middle, high ones towards both ends. */
export function voiceFuel(spectrum: Uint8Array | null, cols: number): Float32Array {
  const out = new Float32Array(cols);
  if (!spectrum?.length) return out;
  // Speech lives in the lower part of the spectrum; the rest would leave the ends dark.
  const used = Math.max(1, Math.floor(spectrum.length * 0.55));
  const mid = (cols - 1) / 2;
  for (let x = 0; x < cols; x++) {
    const away = mid > 0 ? Math.abs(x - mid) / mid : 0;
    const at = Math.min(used - 1, Math.floor(away ** 1.25 * used));
    // Quiet room noise stays below the threshold.
    out[x] = clamp((spectrum[at]! / 255 - 0.22) * 1.55 * (1 + away * 0.35));
  }
  return out;
}

/** Tongues of flame: narrow peaks that wander along the edge, merge and part again (0 to 1). */
export function tongue(x: number, time: number): number {
  const a = Math.sin(x * 0.31 + time * 0.09) + Math.sin(x * 0.173 - time * 0.063 + 1.7) + Math.sin(x * 0.67 + time * 0.14 + 0.6) * 0.6;
  return clamp((a + 1.1) / 3.3) ** 1.6;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export class VoiceFire {
  private heat: Float32Array;
  private sparks: Spark[] = [];
  /** share of the width that burns, from the middle; grows after the start */
  private lit = 0;
  private loud = 0;
  private time = 0;

  constructor(
    readonly cols: number,
    private readonly random: () => number = Math.random,
  ) {
    this.heat = new Float32Array(cols * (FIRE_ROWS + 1));
  }

  /** Whether anything still glows. */
  get burning() {
    return this.sparks.length > 0 || this.heat.some((h) => h > 0.04);
  }

  /** Heat at a height above the edge; row 0 is the edge itself. */
  at(x: number, up: number) {
    return this.heat[up * this.cols + x] ?? 0;
  }

  /** One step of the fire. Without `fuel` it burns down. */
  step(fuel: Float32Array | null) {
    const { cols, heat, random } = this;
    this.lit = fuel ? Math.min(1, this.lit + 0.085 + this.lit * 0.1) : this.lit;
    this.time += 1 + this.loud * 1.5;
    let sum = 0;
    const mid = (cols - 1) / 2;
    // Each square takes the heat of one below it, a little cooler and a little to the side.
    const peaks = Float32Array.from({ length: cols }, (_, x) => tongue(x, this.time));
    for (let up = FIRE_ROWS; up > 0; up--) {
      for (let x = 0; x < cols; x++) {
        const from = Math.max(0, Math.min(cols - 1, x + Math.floor(random() * 3) - 1));
        const below = heat[(up - 1) * cols + from]!;
        heat[up * cols + x] = Math.max(0, below - random() * (0.2 - peaks[x]! * 0.15) - 0.004);
      }
    }
    for (let x = 0; x < cols; x++) {
      const away = mid > 0 ? Math.abs(x - mid) / mid : 0;
      const f = fuel?.[x] ?? 0;
      sum += f;
      const front = this.lit < 1 && Math.abs(away - this.lit) < 0.08 ? 0.75 : 0;
      const target = !fuel || away > this.lit ? 0 : Math.min(1, 0.16 + random() * 0.14 + peaks[x]! * 0.2 + f * (0.25 + peaks[x]! * 0.75) + front) * reach(x, cols);
      const now = heat[x]!;
      // Flares up at once, dies down slowly.
      heat[x] = target > now ? target : Math.max(target, now - (fuel ? 0.12 : 0.09));
    }
    const loud = fuel ? sum / cols : 0;
    // A louder word throws sparks.
    const burst = Math.round(Math.max(0, loud - this.loud) * 40 + loud * 1.4 * random());
    this.loud = this.loud * 0.7 + loud * 0.3;
    for (let i = 0; i < burst && this.sparks.length < 48; i++) {
      const x = mid + (random() + random() - 1) * mid * 0.9;
      this.sparks.push({ x, y: 3 + random() * 5, vx: (random() - 0.5) * 0.7, vy: 0.7 + random() * 0.9, life: 1 });
    }
    for (const s of this.sparks) {
      s.x += s.vx;
      s.y += s.vy;
      s.vx += (random() - 0.5) * 0.25;
      s.life -= 0.045 + random() * 0.02;
    }
    this.sparks = this.sparks.filter((s) => s.life > 0 && s.y < FIRE_ROWS && s.x >= 0 && s.x < cols);
    if (!fuel && !this.burning) this.lit = 0;
  }

  /** One canvas pixel per square; the last row lies on the edge of the composer. */
  draw(ctx: CanvasRenderingContext2D) {
    const { cols } = this;
    ctx.clearRect(0, 0, cols, FIRE_ROWS);
    const put = (x: number, y: number, h: number) => {
      if (h < 0.05) return;
      const [color, alpha] = FLAME[Math.min(FLAME.length - 1, Math.floor(h * FLAME.length))]!;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    };
    for (let x = 0; x < cols; x++) {
      for (let up = 0; up < FIRE_ROWS; up++) put(x, FIRE_ROWS - 1 - up, this.at(x, up));
    }
    for (const s of this.sparks) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = FLAME[Math.max(3, Math.round(s.life * (FLAME.length - 1)))]![0];
      ctx.fillRect(Math.round(s.x), FIRE_ROWS - 1 - Math.round(s.y), 1, 1);
    }
    ctx.globalAlpha = 1;
  }
}
