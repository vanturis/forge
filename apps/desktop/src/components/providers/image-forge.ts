/** What the field shows while an image is being made: drops of molten iron that run into each other, in squares. */

/** From barely warm to bright; never white, it runs for a minute. */
const HEAT = [
  [38, 22, 16],
  [71, 32, 15],
  [107, 42, 16],
  [150, 56, 15],
  [194, 76, 16],
  [232, 105, 27],
  [251, 143, 52],
  [255, 185, 92],
] as const;

/** Ordered dithering: two neighbouring colours mix as a pattern instead of a gradient. */
const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Squares along the longer side. */
const LONG = 60;

export function gridOf(ratio: number): { cols: number; rows: number } {
  return ratio >= 1 ? { cols: LONG, rows: Math.max(8, Math.round(LONG / ratio)) } : { cols: Math.max(8, Math.round(LONG * ratio)), rows: LONG };
}

/** Each drop on a path of its own: speeds across and down, where on the path it starts, its size. */
const DROPS = [
  [0.31, 0.43, 0, 0.21],
  [0.47, 0.29, 1.9, 0.17],
  [0.23, 0.59, 3.7, 0.15],
  [0.61, 0.37, 5.1, 0.12],
  [0.41, 0.67, 2.6, 0.09],
] as const;

/** Colour step of a square, -1 where it stays dark. `grow` from 0 to 1: the drops swell at the start. */
export function heatOf(x: number, y: number, cols: number, rows: number, time: number, grow = 1): number {
  const unit = Math.min(cols, rows);
  let sum = 0;
  for (const [ax, ay, at, size] of DROPS) {
    const dx = x + 0.5 - cols * (0.5 + 0.3 * Math.sin(time * ax * 1.6 + at));
    const dy = y + 0.5 - rows * (0.5 + 0.3 * Math.cos(time * ay * 1.6 + at * 1.3));
    const r = unit * size * grow;
    sum += (r * r) / (dx * dx + dy * dy + 1);
  }
  const level = Math.log2(sum + 0.0001) * 2.1 + 2.2 + (DITHER[(y % 4) * 4 + (x % 4)]! / 16 - 0.5) * 1.5;
  return Math.max(-1, Math.min(HEAT.length - 1, Math.floor(level)));
}

export function drawForge(ctx: CanvasRenderingContext2D, picture: ImageData, time: number, grow = 1) {
  const { width: cols, height: rows, data } = picture;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      const heat = heatOf(x, y, cols, rows, time, grow);
      const [r, g, b] = HEAT[Math.max(0, heat)]!;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = heat < 0 ? 0 : 255;
    }
  }
  ctx.putImageData(picture, 0, 0);
}
