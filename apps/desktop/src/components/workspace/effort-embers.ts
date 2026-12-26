/** The filled part of the effort slider as pixel art: iron that glows hotter the further it reaches, like in the smithy of the website. */

/** Edge of one pixel of the picture, in CSS px. */
export const EMBER_PX = 4;

/** From barely warm iron to white heat. */
const HEAT = ["#47200f", "#6b2a10", "#96380f", "#c24c10", "#e8691b", "#fb8f34", "#ffb95c", "#ffe09a", "#fff4d6"];

/** Ordered dithering: two neighbouring colours mix as a pattern instead of a gradient. */
const DITHER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** Colour step of a pixel: 0 is the coldest. `calm` columns on the left carry the label and do not move. `heat`: 1 is the full fire, less keeps it darker. */
export function heatAt(x: number, y: number, cols: number, calm: number, time: number, heat = 1): number {
  const along = cols > 1 ? x / (cols - 1) : 0;
  const wave = x < calm ? 0 : Math.sin(x * 0.55 - time * 4 + Math.sin(y * 0.9 + time * 1.7)) * 0.9 * Math.min(1, (x - calm) / 6);
  // Under the label the pattern is only hinted at, so the words stay easy to read.
  const dither = (DITHER[y % 4]![x % 4]! / 16 - 0.5) * (x < calm ? 0.3 : 1) + 0.4;
  const level = along ** 1.5 * (HEAT.length - 1.4) * heat + wave * heat + dither;
  return Math.max(0, Math.min(HEAT.length - 1, Math.floor(level)));
}

/** Sparks above the glow at a fill of 0 to 1: none when cold, a shower at the top. */
export function sparkCount(fill: number): number {
  return Math.round(Math.max(0, fill) ** 2 * 9);
}

const noise = (n: number) => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};

/** Draws one frame, one canvas pixel per square. `edge`: columns that glow. `time` in seconds. */
export function drawEmbers(ctx: CanvasRenderingContext2D, cols: number, rows: number, edge: number, calm: number, time: number, heat = 1) {
  ctx.clearRect(0, 0, cols, rows);
  for (let x = 0; x < edge; x++) {
    for (let y = 0; y < rows; y++) {
      ctx.fillStyle = HEAT[heatAt(x, y, cols, calm, time, heat)]!;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const room = edge - calm;
  if (room < 3) return;
  ctx.fillStyle = HEAT[Math.round((HEAT.length - 1) * (0.4 + heat * 0.6))]!;
  for (let i = 0; i < sparkCount((edge / cols) * heat); i++) {
    const life = time * (0.5 + noise(i) * 0.6) + noise(i + 40);
    const x = calm + Math.floor(noise(i + Math.floor(life) * 17) * room);
    ctx.fillRect(x, rows - 1 - Math.floor((life % 1) * rows), 1, 1);
  }
}
