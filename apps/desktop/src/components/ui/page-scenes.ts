import { blend, css, drawCat, heat, inks, layer, lightUp, paintBricks, rand, rect, robotBody, sprite, type Light, type RGB } from "@scenes/pixel-stage";
import { picture, type Picture } from "./picture";
import { armchair, bench, bookcase, cabinet, calendar, cart, chart, coffee, cordLamp, crate, dial, disc, door, goods, GOODS, grindstone, plankWall, plant, plasterWall, quench, rolls, scales, stairs, stoneWall, table, telescope } from "./page-props";

/**
 * The pictures at the head of the app's pages, one made for each: the workshop at the time of day it really is
 * (start), the store at the harbour (projects), the office where the robots talk (sessions) and the clock tower
 * where the day is written down (report). Each is one picture across the whole page: nothing stands in it twice,
 * a wider page shows more of the room. The right end comes first, because the left one lies behind the title.
 * Engine and robots come from the website, the furniture from page-props.ts.
 */
export type PageRoom = "start" | "store" | "desks" | "chronicle";

/** Height in pixels of the picture; the head of a page shows its lower part when it is lower than that. */
const H = 56;
const FLOOR = 46;
/** where the robots put their feet */
const GROUND = FLOOR + 3;
interface Walker {
  x: number;
  dir: 1 | -1;
  moving: boolean;
}

interface Stage {
  W: number;
  clock: number;
  /** lit by the lights */
  b: CanvasRenderingContext2D;
  /** shines by itself */
  g: CanvasRenderingContext2D;
  fire: ReturnType<typeof heat>;
  lights: Light[];
  robot(w: Walker, eye?: string | null, y?: number): number;
}

interface PageScene {
  wall(g: CanvasRenderingContext2D, W: number, H: number, floor: number): void;
  /** what never moves, once per width */
  furnish(g: CanvasRenderingContext2D, W: number): void;
  step(dt: number): void;
  draw(s: Stage): void;
}

const LAMP: RGB = [255, 214, 160];
const CALM = "#8fd6c0";
const ARM = "#b9b1a8";
const BUSY = "#ffd166";

const go = (w: Walker, to: number, dt: number, speed = 24) => {
  const d = to - w.x;
  w.moving = Math.abs(d) >= 0.5;
  if (w.moving) w.dir = d > 0 ? 1 : -1;
  w.x += Math.sign(d) * Math.min(Math.abs(d), speed * dt);
  return !w.moving;
};

/** Places the furniture from the right, each piece once. What finds no room is left out; what is left over goes between the pieces. */
export function arrange<K extends string>(W: number, pieces: ReadonlyArray<readonly [K, number]>): Partial<Record<K, number>> {
  const need = pieces.reduce((n, [, w]) => n + w + 7, 0);
  const gap = 7 + Math.max(0, W - need) / pieces.length;
  const at: Partial<Record<K, number>> = {};
  let x = W - 3;
  for (const [key, w] of pieces) {
    x -= w;
    if (x < -w / 2) break;
    at[key] = Math.round(x);
    x -= gap;
  }
  return at;
}

const lamp = (s: Stage, x: number, y: number, r: number, i: number, c: RGB = LAMP) => s.lights.push({ x, y, r, i, c });
function cordLight(s: Stage, x: number, y: number, i = 1, r = 62) {
  rect(s.g, css(blend(s.fire.hot, s.fire.white, 0.5)), x - 2, y + 4, 5, 1);
  lamp(s, x, y + 6, r, i);
}
function lanternLight(s: Stage, x: number, y: number, r = 46, i = 1) {
  rect(s.g, s.fire.iron(0.8 + Math.sin(s.clock * 6 + x) * 0.08), x - 1, y + 1, 3, 3);
  lamp(s, x, y + 3, r, i + Math.sin(s.clock * 7) * 0.04);
}
/** Two wisps that rise and fade. */
function steam(s: Stage, x: number, y: number) {
  for (const k of [0, 0.5]) {
    const life = (s.clock * 0.6 + k) % 1;
    rect(s.g, life < 0.5 ? "#a8a19a" : "#5d5853", x + Math.sin(life * 7 + k * 5) * 1.4, y - life * 7, 1, 1);
  }
}

// ---- the sky outside, as late as it is

/** Colours of the sky from top to bottom, and how much light it sends into the room, by the hour. */
const SKIES: ReadonlyArray<{ at: number; top: RGB; low: RGB; light: number }> = [
  { at: 0, top: [14, 18, 42], low: [30, 38, 74], light: 0.28 },
  { at: 5, top: [28, 32, 72], low: [92, 66, 98], light: 0.35 },
  { at: 7, top: [92, 116, 168], low: [244, 164, 112], light: 0.75 },
  { at: 10, top: [96, 160, 214], low: [178, 214, 232], light: 1.05 },
  { at: 16, top: [92, 150, 206], low: [206, 214, 214], light: 1 },
  { at: 18.5, top: [84, 72, 128], low: [246, 134, 80], light: 0.75 },
  { at: 20.5, top: [26, 28, 66], low: [84, 52, 92], light: 0.38 },
  { at: 24, top: [14, 18, 42], low: [30, 38, 74], light: 0.28 },
];

export function skyAt(hour: number) {
  const i = Math.max(1, SKIES.findIndex((s) => s.at >= hour));
  const [a, b] = [SKIES[i - 1]!, SKIES[i]!];
  const k = (hour - a.at) / (b.at - a.at);
  return { top: blend(a.top, b.top, k), low: blend(a.low, b.low, k), light: a.light + (b.light - a.light) * k };
}

/** Sky, sun or moon, stars and clouds behind an opening; `half(y)` narrows it to a round one. */
function drawSky(s: Stage, x: number, y: number, w: number, h: number, now: Date, half?: (y: number) => number) {
  const { g, clock } = s;
  const hour = now.getHours() + now.getMinutes() / 60;
  const sky = skyAt(hour);
  const day = hour >= 6 && hour < 20;
  const span = (row: number): [number, number] => {
    const cut = half ? Math.max(0, Math.round(w / 2 - half(row))) : 0;
    return [x + cut, w - cut * 2];
  };
  const dot = (color: string, px: number, py: number, pw: number) => {
    if (py < 0 || py >= h) return;
    const [from, len] = span(py);
    const left = Math.max(from, x + px);
    const right = Math.min(from + len, x + px + pw);
    if (right > left) rect(g, color, left, y + py, right - left, 1);
  };
  for (let row = 0; row < h; row++) dot(css(blend(sky.top, sky.low, Math.round((row / h) * 7) / 7)), 0, row, w);
  if (!day) for (let k = 0; k < w / 5; k++) if (Math.sin(clock * 1.3 + k * 2.1) > -0.7) dot(k % 3 ? "#aab4d8" : "#f4ecd2", Math.round((k * 23.7) % w), Math.round((k * 7.3) % (h * 0.7)), 1);
  // sun or moon crosses once from rise to set
  const k = day ? (hour - 6) / 14 : ((hour + 4) % 24) / 10;
  const cx = Math.round(5 + k * (w - 11));
  const cy = Math.round(h * 0.6 - Math.sin(k * Math.PI) * h * 0.38);
  for (const [dy, r] of [[-3, 1], [-2, 2], [-1, 3], [0, 3], [1, 3], [2, 2], [3, 1]] as const) dot(day ? "#ffe39a" : "#e9e4d2", cx - r, cy + dy, r * 2 + 1);
  const cloud = css(blend(sky.low, day ? [255, 255, 255] : [120, 126, 160], 0.45));
  for (const [i, cw, row] of [[0, 13, 5], [0.55, 8, Math.round(h * 0.45)]] as const) {
    const px = Math.round(((clock * 0.7 + i * (w + 20)) % (w + 20)) - 16);
    dot(cloud, px + 3, row - 1, cw - 6);
    dot(cloud, px, row, cw);
    dot(cloud, px + 1, row + 1, cw - 3);
  }
  lamp(s, x + w / 2, y + h * 0.6, w * 0.6 + 26, sky.light, blend(sky.low, [255, 255, 255], 0.35));
  return { sky, day, dot };
}

// ---- start: the workshop, with a window

function start(): PageScene {
  const PIECES = [["hearth", 42], ["anvil", 58], ["window", 66], ["bench", 54], ["grind", 28], ["door", 40], ["quench", 26], ["stairs", 48], ["plant", 16]] as const;
  const PANE = { w: 58, h: 26, y: 8 };
  const w: Walker = { x: 0, dir: 1, moving: false };
  let at: ReturnType<typeof arrange<(typeof PIECES)[number][0]>> = {};
  let forge = 0;
  let anvil = 0;
  let glow = 0.7;
  let state: "strike" | "carry" | "heat" | "return" = "strike";
  let t = 0;
  let flash = 0;
  let sparks: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  let awake = 0;
  return {
    wall: paintBricks,
    furnish(g, W) {
      at = arrange(W, PIECES);
      forge = (at.hearth ?? W - 42) + 9;
      anvil = (at.anvil ?? forge - 70) + 24;
      w.x = anvil - 13;
      if (at.window !== undefined) {
        const x = at.window + 4;
        rect(g, "#5a3b26", x - 3, PANE.y - 3, PANE.w + 6, PANE.h + 6);
        rect(g, "#8a5f3d", x - 3, PANE.y - 3, PANE.w + 6, 1);
        rect(g, "#99704a", x - 5, PANE.y + PANE.h + 2, PANE.w + 10, 2);
        rect(g, "#4a2f1e", x - 5, PANE.y + PANE.h + 4, PANE.w + 10, 1);
        // a chest below it
        rect(g, "#5a3b26", x + 6, FLOOR - 7, 24, 9);
        rect(g, "#7d5232", x + 6, FLOOR - 9, 24, 3);
        rect(g, "#d9a441", x + 17, FLOOR - 7, 2, 3);
      }
      if (at.bench !== undefined) {
        bench(g, at.bench, FLOOR);
        cordLamp(g, at.bench + 27, 3);
      }
      if (at.grind !== undefined) grindstone(g, at.grind, FLOOR);
      if (at.door !== undefined) door(g, at.door, FLOOR);
      if (at.quench !== undefined) quench(g, at.quench, FLOOR);
      if (at.stairs !== undefined) stairs(g, at.stairs, FLOOR);
      if (at.plant !== undefined) plant(g, at.plant, FLOOR);
      // tongs, a hammer and a saw above the anvil
      const rail = anvil - 16;
      rect(g, "#7a5235", rail, 13, 34, 2);
      rect(g, "#99704a", rail, 13, 34, 1);
      const COLORS = { l: "#d9d0c5", s: "#a59d95", d: "#756d67", w: "#7d5232" };
      sprite(g, ["l.d", "l.d", ".s.", "l.d", "l.d", "l.d"], COLORS, rail + 3, 15);
      sprite(g, ["..w..", "..w..", "..w..", "lssdd", "sssss"], COLORS, rail + 10, 15);
      sprite(g, ["ww......", "wwssssss", ".wssssd.", "..d.d..."], COLORS, rail + 20, 15);
      // the hearth with its hood, up to the ceiling
      for (let y = 0; y < 22; y++) {
        const half = y < 10 ? 9 : 9 + Math.round((y - 10) * 0.9);
        rect(g, y % 5 === 4 ? "#4b3830" : "#6b5346", forge + 12 - half, y, half * 2, 1);
      }
      rect(g, "#a57f3a", forge - 9, 21, 42, 2);
      rect(g, "#6d5a4e", forge - 7, FLOOR - 13, 38, 13);
      rect(g, "#8a7466", forge - 8, FLOOR - 14, 40, 2);
      for (let y = FLOOR - 10; y < FLOOR; y += 4) rect(g, "#4a3d36", forge - 7, y, 38, 1);
      rect(g, "#17100d", forge + 4, FLOOR - 9, 16, 6);
      // anvil on its block
      rect(g, "#6b4a32", anvil - 4, FLOOR - 5, 11, 8);
      rect(g, "#8a6244", anvil - 4, FLOOR - 5, 11, 1);
      sprite(g, ["lllllllllllll", ".dssssssssss.", "...dssssss...", "....dsss.....", "...dsssss...."], { l: "#d2cac0", s: "#8b847d", d: "#5f5953" }, anvil - 5, FLOOR - 10);
    },
    step(dt) {
      t += dt;
      flash = Math.max(0, flash - dt * 5);
      awake = awake > 0 ? awake - dt : Math.random() < dt / 14 ? 2.6 : 0;
      if (state === "strike") {
        const before = t % 0.9;
        glow = Math.max(0.15, glow - dt * 0.09);
        if (before - dt < 0.55 && before >= 0.55) {
          flash = 1;
          for (let i = 0; i < 9; i++) sparks.push({ x: anvil + 1, y: FLOOR - 12, vx: rand(-38, 38), vy: rand(-46, -10), life: rand(0.25, 0.7) });
        }
        if (t > 8.1) [state, t] = ["carry", 0];
      } else if (state === "carry" && go(w, forge - 14, dt)) [state, t] = ["heat", 0];
      else if (state === "heat") {
        w.dir = 1;
        glow = Math.min(1, glow + dt * 0.4);
        if (t > 2.6) [state, t] = ["return", 0];
      } else if (state === "return" && go(w, anvil - 13, dt)) {
        w.dir = 1;
        [state, t] = ["strike", 0];
      }
      for (const p of sparks) {
        p.vy += 130 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
      }
      sparks = sparks.filter((p) => p.life > 0);
    },
    draw(s) {
      const { b, g, clock } = s;
      const now = new Date();
      if (at.window !== undefined) {
        const x = at.window + 4;
        const { sky, day } = drawSky(s, x, PANE.y, PANE.w, PANE.h, now);
        // roofs far away, with a light here and there when it is dark
        for (const [hx, hw, hh] of [[0, 9, 5], [9, 6, 9], [15, 14, 4], [29, 7, 7], [36, 12, 5], [48, 10, 8]] as const) {
          rect(g, css(blend(sky.low, [22, 20, 34], day ? 0.6 : 0.8)), x + hx, PANE.y + PANE.h - hh, hw, hh);
          if (!day) rect(g, "#ffcf7a", x + hx + 2, PANE.y + PANE.h - hh + 2, 1, 1);
        }
        for (const bx of [0, 19, 38, PANE.w - 1]) rect(g, "#3a2619", x + bx, PANE.y, 1, PANE.h);
        rect(g, "#3a2619", x, PANE.y + 12, PANE.w, 1);
        // on the sill the cat and a pot of herbs
        glowGone(s, x + 34, PANE.y + PANE.h - 6, 21, 8);
        drawCat(b, x + 36, PANE.y + PANE.h + 2, awake > 0, clock);
        glowGone(s, x + 6, PANE.y + PANE.h - 5, 7, 7);
        rect(b, "#9a5a3a", x + 7, PANE.y + PANE.h - 1, 5, 3);
        sprite(b, ["g.l.g.g", ".glglg.", "..glg.."], { g: "#4f7d5a", l: "#79a883" }, x + 6, PANE.y + PANE.h - 4);
        lamp(s, x + 34, PANE.y + PANE.h - 4, 40, 0.7);
      }
      if (at.bench !== undefined) {
        cordLight(s, at.bench + 27, 3, 1.1, 60);
        dial(b, at.bench + 41, 19, 6, now);
        rect(b, "#9a4640", at.bench + 22, FLOOR - 16, 3, 3);
        steam(s, at.bench + 23, FLOOR - 17);
      }
      if (at.grind !== undefined) {
        disc(b, "#8a8078", at.grind + 13, FLOOR - 12, 8);
        disc(b, "#a39a90", at.grind + 13, FLOOR - 12, 6);
        for (let i = -5; i < 6; i++) rect(b, "#6d645d", at.grind + 13 + Math.cos(clock * 1.6) * i, FLOOR - 12 + Math.sin(clock * 1.6) * i, 1, 1);
        lamp(s, at.grind + 13, 24, 40, 0.55);
      }
      if (at.door !== undefined) lanternLight(s, at.door + 35, 20, 58, 1.1);
      if (at.quench !== undefined) lamp(s, at.quench + 12, 22, 38, 0.6);
      if (at.stairs !== undefined) lamp(s, at.stairs + 24, 16, 48, 0.6);
      // fire in the hearth
      for (let x = 0; x < 34; x++) {
        const lick = Math.sin(clock * 7 + x * 0.9) + Math.sin(clock * 11 + x * 2.3);
        const tall = Math.round((3.5 + lick * 1.3) * Math.sin(((x + 1) / 35) * Math.PI) * 1.7);
        for (let y = 0; y < tall; y++) rect(g, s.fire.iron(0.95 - (y / 8) * 0.75), forge - 5 + x, FLOOR - 15 - y, 1, 1);
        if (x > 1 && x < 32) rect(g, s.fire.iron(0.45 + Math.sin(clock * 3 + x) * 0.2), forge - 5 + x, FLOOR - 14, 1, 1);
      }
      lamp(s, forge + 12, FLOOR - 16, 88, 1.25 + Math.sin(clock * 9) * 0.05 + Math.sin(clock * 5.3) * 0.05, s.fire.warm);
      lamp(s, anvil, FLOOR - 12, 36 + flash * 24, 0.45 + glow * 0.4 + flash * 0.8, s.fire.warm);
      const top = s.robot(w, state === "strike" ? s.fire.iron(0.7) : CALM);
      const x = Math.round(w.x);
      const iron = (ix: number, iy: number) => {
        rect(g, s.fire.iron(0.2 + glow * 0.7), ix, iy, 7, 2);
      };
      if (state === "strike") {
        iron(anvil - 2, FLOOR - 12);
        const up = t % 0.9 < 0.55;
        rect(b, ARM, x + 3, up ? top - 1 : top + 3, 4, 2);
        rect(b, "#7d5232", x + 6, up ? top - 7 : top + 2, up ? 1 : 7, up ? 7 : 1);
        rect(b, "#cfc7be", up ? x + 4 : x + 12, up ? top - 9 : top, up ? 6 : 3, up ? 3 : 5);
      } else {
        const d = w.dir;
        rect(b, ARM, d > 0 ? x + 3 : x - 7, top + 3, 5, 2);
        iron(d > 0 ? x + 8 : x - 14, top + 3);
      }
      lamp(s, x, top, 32, 0.5);
      for (const p of sparks) rect(g, s.fire.iron(0.35 + p.life), p.x, p.y, 1, 1);
    },
  };
}

// ---- store: a rack full of crates, a crane, and the gate to the harbour

function store(): PageScene {
  const PIECES = [["gate", 64], ["pile", 40], ["rack", 80], ["map", 40], ["scales", 42], ["cart", 32], ["door", 40], ["stairs", 48], ["barrels", 26], ["plant", 16]] as const;
  const COL = 14;
  const COLS = 5;
  const ROWS = [16, 28, 41];
  let at: ReturnType<typeof arrange<(typeof PIECES)[number][0]>> = {};
  let cells: { x: number; y: number; kind: number | null }[] = [];
  let W = 0;
  let to = 0;
  const w: Walker = { x: 0, dir: 1, moving: false };
  let goal = 0;
  let rest = 2;
  const crane = { x: 0, rope: 4, load: null as number | null };
  let job: { a: number; b: number; step: "over" | "down" | "up" | "bring" | "lower" | "back" } | null = null;
  let t = 0;
  const move = (key: "x" | "rope", goalAt: number, speed: number, dt: number) => {
    const d = goalAt - crane[key];
    crane[key] += Math.sign(d) * Math.min(Math.abs(d), speed * dt);
    return Math.abs(d) < 0.5;
  };
  return {
    wall: plankWall,
    furnish(g, width) {
      W = width;
      at = arrange(W, PIECES);
      job = null;
      crane.load = null;
      crane.rope = 4;
      const gate = at.gate ?? W - 64;
      const pile = at.pile ?? gate - 48;
      const rack = at.rack ?? pile - 88;
      to = gate + 10;
      crane.x = pile + 15;
      // what the rack holds, drawn up by hand so that no board looks like the other
      const HELD = [[0, null, 6, 2, null], [8, 3, null, 4, 1], [5, 7, 0, null, 6]];
      cells = HELD.flatMap((row, j) => row.map((kind, i) => ({ x: rack + 5 + i * COL, y: ROWS[j]! - 9, kind })));
      // the last free place is on top of the pile
      cells.push({ x: pile + 12, y: FLOOR - 32, kind: null });
      const wide = COLS * COL + 6;
      rect(g, "#241a16", rack, 5, wide, FLOOR - 5);
      for (const y of ROWS) {
        rect(g, "#a0632f", rack, y, wide, 2);
        rect(g, "#c98445", rack, y, wide, 1);
      }
      for (const px of [rack, rack + wide - 2]) {
        rect(g, "#5f7280", px, 4, 2, FLOOR - 4);
        rect(g, "#8499a8", px, 4, 1, FLOOR - 4);
      }
      // the pile: every crate of another size
      crate(g, pile, FLOOR - 13, 17, 13, 1);
      crate(g, pile + 18, FLOOR - 10, 13, 10, 5);
      crate(g, pile + 32, FLOOR - 7, 8, 7, 2);
      crate(g, pile + 5, FLOOR - 23, 20, 10, 4);
      // the gate, its shutter rolled up
      rect(g, "#5e5350", gate, 3, 62, FLOOR - 3);
      rect(g, "#857670", gate, 3, 62, 6);
      for (let y = 4; y < 9; y += 2) rect(g, "#4b4240", gate + 3, y, 56, 1);
      rect(g, "#d9a441", gate + 2, 10, 2, FLOOR - 10);
      for (let y = 12; y < FLOOR; y += 6) rect(g, "#2c2522", gate + 2, y, 2, 3);
      // the rail of the crane ends at the rack
      rect(g, "#7b6d67", rack - 6, 1, gate - rack + 6, 2);
      rect(g, "#a0918a", rack - 6, 1, gate - rack + 6, 1);
      if (at.map !== undefined) {
        chart(g, at.map);
        cabinet(g, at.map + 1, FLOOR);
      }
      if (at.scales !== undefined) {
        scales(g, at.scales, FLOOR);
        cordLamp(g, at.scales + 18, 4);
      }
      if (at.cart !== undefined) cart(g, at.cart, FLOOR);
      if (at.door !== undefined) door(g, at.door, FLOOR);
      if (at.stairs !== undefined) stairs(g, at.stairs, FLOOR);
      if (at.barrels !== undefined) quench(g, at.barrels, FLOOR);
      if (at.plant !== undefined) plant(g, at.plant, FLOOR);
      w.x = goal = rack + 30;
    },
    step(dt) {
      t += dt;
      if (!job && t > 1.4) {
        const full = cells.flatMap((c, i) => (c.kind !== null ? [i] : []));
        const free = cells.flatMap((c, i) => (c.kind === null ? [i] : []));
        if (full.length && free.length) job = { a: full[Math.floor(rand(0, full.length))]!, b: free[Math.floor(rand(0, free.length))]!, step: "over" };
        t = 0;
      }
      if (job) {
        const [a, b] = [cells[job.a]!, cells[job.b]!];
        if (job.step === "over" && move("x", a.x + 5, 34, dt)) job.step = "down";
        else if (job.step === "down" && move("rope", a.y - 3, 22, dt)) {
          crane.load = a.kind;
          a.kind = null;
          job.step = "up";
        } else if (job.step === "up" && move("rope", 4, 22, dt)) job.step = "bring";
        else if (job.step === "bring" && move("x", b.x + 5, 34, dt)) job.step = "lower";
        else if (job.step === "lower" && move("rope", b.y - 3, 22, dt)) {
          b.kind = crane.load;
          crane.load = null;
          job.step = "back";
        } else if (job.step === "back" && move("rope", 4, 22, dt)) {
          job = null;
          t = 0;
        }
      }
      // the keeper of the store walks up and down with a list
      if (go(w, goal, dt, 16) && (rest -= dt) < 0) {
        goal = rand((at.map ?? at.rack ?? 40) + 10, to);
        rest = rand(2, 5);
      }
    },
    draw(s) {
      const { b, g, clock } = s;
      const gate = at.gate ?? W - 64;
      // the harbour: sky, water with the light on it, a freighter that takes its time
      const { sky, day } = drawSky(s, gate + 5, 10, 52, FLOOR - 22, new Date());
      const water = blend(sky.low, [24, 52, 74], 0.6);
      rect(g, css(water), gate + 5, FLOOR - 12, 52, 12);
      for (let i = 0; i < 11; i++) rect(g, css(blend(water, sky.low, 0.5)), gate + 6 + ((i * 17 + Math.floor(clock * 1.5 + i)) % 47), FLOOR - 11 + (i % 6) * 2, 4, 1);
      const ship = gate + 5 + ((clock * 1.6 + 26) % 96) - 38;
      const part = (color: string, x: number, y: number, pw: number, ph: number) => {
        const from = Math.max(gate + 5, Math.round(x));
        const end = Math.min(gate + 57, Math.round(x) + pw);
        if (end > from) rect(g, color, from, y, end - from, ph);
      };
      const shade = (c: RGB) => css(blend(c, sky.low, day ? 0.15 : 0.55));
      part(shade([122, 48, 40]), ship, FLOOR - 13, 34, 4);
      part(shade([60, 40, 44]), ship + 2, FLOOR - 9, 30, 1);
      for (const [dx, dy, c] of [[8, 4, [179, 99, 44]], [15, 4, [79, 125, 90]], [22, 4, [168, 134, 54]], [15, 7, [63, 111, 143]]] as const) part(shade(c), ship + dx, FLOOR - 13 - dy, 6, 3);
      part(shade([222, 214, 200]), ship + 1, FLOOR - 20, 5, 7);
      part(day ? shade([70, 90, 110]) : "#ffcf7a", ship + 2, FLOOR - 18, 3, 1);
      rect(b, "#7a6656", gate + 5, FLOOR - 1, 52, 2);

      for (const c of cells) if (c.kind !== null) goods(b, c.x, c.y, c.kind % GOODS);
      const x = Math.round(crane.x);
      const y = Math.round(crane.rope);
      rect(b, "#c2452d", x - 5, 2, 11, 3);
      rect(b, "#e0705a", x - 5, 2, 11, 1);
      rect(b, "#cfc7be", x, 5, 1, Math.max(0, y - 3));
      rect(b, "#cfc7be", x - 4, y + 1, 9, 1);
      rect(b, "#8a817b", x - 5, y + 2, 1, 3);
      rect(b, "#8a817b", x + 5, y + 2, 1, 3);
      if (crane.load !== null) goods(b, x - 5, y + 3, crane.load % GOODS);
      if (job && Math.floor(clock * 4) % 2) rect(g, s.fire.iron(0.75), x + 4, 3, 1, 1);
      lamp(s, x, y + 8, 44, 0.9, s.fire.warm);
      if (at.rack !== undefined) lamp(s, at.rack + 38, 20, 66, 1);
      if (at.pile !== undefined) lamp(s, at.pile + 18, 24, 40, 0.6);
      if (at.map !== undefined) {
        lamp(s, at.map + 19, 20, 46, 0.95);
        // pins on the map, one of them blinks
        for (const [k, [px, py]] of ([[11, 12], [24, 11], [29, 16], [14, 17]] as const).entries()) rect(g, k === Math.floor(clock * 0.5) % 4 ? s.fire.iron(1) : "#c2452d", at.map + px, py, 1, 1);
      }
      if (at.scales !== undefined) {
        const tip = Math.round(Math.sin(clock * 1.1) * 1.4);
        const [sx, sy] = [at.scales + 17, FLOOR - 26];
        for (let i = -8; i <= 8; i++) rect(b, "#e8c777", sx + i, sy + Math.round((i / 8) * tip), 1, 1);
        for (const side of [-1, 1]) {
          rect(b, "#a57f3a", sx + side * 8, sy + side * tip + 1, 1, 4);
          rect(b, "#d9a441", sx + side * 8 - 3, sy + side * tip + 5, 7, 1);
        }
        cordLight(s, at.scales + 18, 4, 1.05, 58);
      }
      if (at.cart !== undefined) lamp(s, at.cart + 16, 26, 38, 0.6);
      if (at.door !== undefined) lanternLight(s, at.door + 35, 20, 54);
      if (at.stairs !== undefined) lamp(s, at.stairs + 24, 18, 46, 0.6);
      const top = s.robot(w, rest < 0.3 ? null : CALM);
      const rx = Math.round(w.x);
      const d = w.dir;
      rect(b, ARM, d > 0 ? rx + 3 : rx - 7, top + 3, 4, 2);
      rect(b, "#efe4cc", d > 0 ? rx + 6 : rx - 10, top, 5, 6);
      rect(b, "#7d5232", d > 0 ? rx + 6 : rx - 10, top, 5, 1);
      for (let i = 0; i < 2; i++) rect(b, "#8a7a62", d > 0 ? rx + 7 : rx - 9, top + 2 + i * 2, 3, 1);
      lamp(s, rx, top, 34, 0.7);
    },
  };
}

// ---- desks: the office where the robots talk: a big screen, the switchboard, two at a table

function desks(): PageScene {
  const PIECES = [["screen", 74], ["board", 50], ["table", 58], ["tube", 24], ["chair", 28], ["books", 38], ["coffee", 24], ["door", 40], ["plant", 16], ["stairs", 48]] as const;
  let at: ReturnType<typeof arrange<(typeof PIECES)[number][0]>> = {};
  let W = 0;
  /** lines on the screen: whose, and how far they are written */
  let lines: { mine: boolean; len: number; full: number }[] = [];
  let pause = 0;
  const w: Walker = { x: 0, dir: 1, moving: false };
  let wires: { from: number; to: number; color: string }[] = [];
  let plug = 0;
  let capsule = 0;
  const WIRES = ["#c2452d", "#d9a441", "#6699ba", "#79a883"];
  const jack = (i: number) => ({ x: (at.board ?? 0) + 5 + (i % 8) * 5, y: 15 + Math.floor(i / 8) * 5 });
  return {
    wall: plasterWall,
    furnish(g, width) {
      W = width;
      at = arrange(W, PIECES);
      lines = [[false, 24], [true, 14], [false, 30], [false, 18], [true, 10], [false, 0]].map(([mine, full]) => ({ mine: mine as boolean, len: full as number, full: (full as number) || 27 }));
      const screen = at.screen ?? W - 74;
      // the screen on the wall and the long desk below it
      rect(g, "#857670", screen + 20, 5, 50, 27);
      rect(g, "#a59d95", screen + 20, 5, 50, 1);
      rect(g, "#141a1a", screen + 22, 7, 46, 23);
      table(g, screen + 16, FLOOR, 56, 10);
      rect(g, "#4b4240", screen + 22, FLOOR - 12, 16, 2);
      for (let i = 0; i < 7; i++) rect(g, "#a59d95", screen + 23 + i * 2, FLOOR - 12, 1, 1);
      rect(g, "#efe4cc", screen + 48, FLOOR - 11, 8, 1);
      rect(g, "#6699ba", screen + 60, FLOOR - 13, 3, 3);
      if (at.board !== undefined) {
        const x = at.board;
        rect(g, "#563822", x, 9, 46, FLOOR - 9);
        rect(g, "#99704a", x - 1, 8, 48, 2);
        rect(g, "#2c2522", x + 2, 12, 42, 18);
        rect(g, "#8a5f3d", x - 1, 31, 48, 3);
        for (let i = 0; i < 24; i++) rect(g, "#a57f3a", jack(i).x, jack(i).y + 2, 2, 2);
        rect(g, "#75502f", x + 4, 37, 17, 7);
        rect(g, "#75502f", x + 25, 37, 17, 7);
      }
      if (at.table !== undefined) {
        const x = at.table + 29;
        rect(g, "#99704a", x - 12, FLOOR - 9, 25, 1);
        rect(g, "#7a5235", x - 11, FLOOR - 8, 23, 1);
        rect(g, "#563822", x - 1, FLOOR - 7, 3, 8);
        rect(g, "#563822", x - 5, FLOOR + 1, 11, 2);
        cordLamp(g, x, 5);
        // a picture of the anvil
        rect(g, "#a57f3a", x - 27, 12, 17, 13);
        rect(g, "#2f3f4a", x - 26, 13, 15, 11);
        sprite(g, [".xxxxxxxx", "xxxxxxxx.", "..xxxx...", "...xx....", ".xxxxxx.."], { x: "#d9864a" }, x - 23, 16);
      }
      if (at.tube !== undefined) {
        const x = at.tube;
        rect(g, "#6a5a4c", x + 8, 0, 6, 28);
        rect(g, "#a08a6d", x + 8, 0, 1, 28);
        rect(g, "#4a5a5a", x + 10, 0, 2, 28);
        for (const y of [4, 15]) rect(g, "#c7ab7c", x + 7, y, 8, 2);
        rect(g, "#8d7a5c", x + 4, 27, 14, 3);
        rect(g, "#6a5a4c", x + 3, 30, 16, FLOOR - 30);
        rect(g, "#a08a6d", x + 3, 30, 1, FLOOR - 30);
        rect(g, "#1f1814", x + 6, 32, 10, 6);
        rect(g, "#efe4cc", x + 7, 41, 7, 3);
      }
      if (at.chair !== undefined) armchair(g, at.chair, FLOOR);
      if (at.books !== undefined) bookcase(g, at.books, FLOOR);
      if (at.coffee !== undefined) coffee(g, at.coffee, FLOOR);
      if (at.door !== undefined) door(g, at.door, FLOOR);
      if (at.plant !== undefined) plant(g, at.plant, FLOOR);
      if (at.stairs !== undefined) stairs(g, at.stairs, FLOOR);
      wires = [{ from: 1, to: 11, color: WIRES[0]! }, { from: 14, to: 21, color: WIRES[1]! }, { from: 5, to: 7, color: WIRES[2]! }];
      w.x = (at.board ?? W * 0.5) + 14;
    },
    step(dt) {
      const last = lines.at(-1)!;
      if (last.len < last.full) last.len += dt * (last.mine ? 26 : 13);
      else if ((pause += dt) > (last.mine ? 0.7 : 1.5)) {
        pause = 0;
        const mine = !last.mine && Math.random() < 0.4;
        lines = [...lines.slice(1), { mine, len: 0, full: Math.round(mine ? rand(7, 18) : rand(14, 38)) }];
      }
      capsule = (capsule + dt * 0.35) % 3;
      // the operator goes from socket to socket
      if (at.board !== undefined) {
        const next = wires[0]!;
        if (go(w, jack(next.to).x - 6, dt, 18)) {
          w.dir = 1;
          if ((plug += dt) > 2) {
            plug = 0;
            const free = Array.from({ length: 24 }, (_, i) => i).filter((i) => !wires.some((x) => x.from === i || x.to === i));
            const pick = () => free.splice(Math.floor(rand(0, free.length)), 1)[0]!;
            wires = [...wires.slice(1), { from: pick(), to: pick(), color: next.color }];
          }
        }
      }
    },
    draw(s) {
      const { b, g, clock } = s;
      const screen = at.screen ?? W - 74;
      for (const [k, l] of lines.entries()) {
        const n = Math.round(Math.min(40, l.len));
        // what the user wrote stands on the right, like in the chat
        if (n > 0) rect(g, l.mine ? s.fire.iron(0.6) : k === lines.length - 1 ? "#c9fff0" : CALM, l.mine ? screen + 66 - n : screen + 24, 9 + k * 3, n, 2);
      }
      const last = lines.at(-1)!;
      if (Math.floor(clock * 3) % 2) rect(g, "#e9fff7", last.mine ? screen + 66 : screen + 25 + Math.round(last.len), 24, 1, 2);
      lamp(s, screen + 45, 20, 62, 1.15, [160, 226, 208]);
      lamp(s, screen + 40, FLOOR - 6, 40, 0.6);
      const typing = !last.mine && last.len < last.full;
      const sit = screen + 11;
      const st = s.robot({ x: sit, dir: 1, moving: false }, Math.floor(clock * 2) % 11 === 0 ? null : CALM);
      rect(b, ARM, sit + 3, st + 3 - (typing ? Math.floor(clock * 9) % 2 : 0), 8, 2);

      if (at.board !== undefined) {
        lamp(s, at.board + 23, 16, 50, 0.95);
        for (let i = 0; i < 24; i++) {
          const j = jack(i);
          const wired = wires.some((x) => x.from === i || x.to === i);
          rect(g, wired ? s.fire.iron(0.85) : Math.sin(clock * 0.9 + i * 2.7) > 0.93 ? "#e9fff7" : "#4b4038", j.x, j.y, 2, 1);
        }
        for (const wire of wires) {
          const [a, z] = [jack(wire.from), jack(wire.to)];
          for (let i = 0; i <= 24; i++) {
            const k = i / 24;
            rect(b, wire.color, a.x + (z.x - a.x) * k, a.y + 3 + (z.y - a.y) * k + Math.sin(k * Math.PI) * 5, 1, 1);
          }
        }
        const top = s.robot(w, plug > 0 ? BUSY : CALM);
        const x = Math.round(w.x);
        rect(b, ARM, w.dir > 0 ? x + 3 : x - 5, plug > 0 ? top - 4 : top + 3, 2, plug > 0 ? 8 : 5);
        // a headset
        rect(b, "#2c2522", x - 5, top - 9, 10, 1);
        rect(b, "#c2452d", x + (w.dir > 0 ? -6 : 5), top - 6, 2, 4);
      }
      if (at.table !== undefined) {
        const x = at.table + 29;
        cordLight(s, x, 5, 1.1, 62);
        // one talks with its hands, the other listens and drinks; then the other way round
        const first = Math.floor(clock / 5) % 2 === 0;
        for (const side of [-1, 1] as const) {
          const talks = (side < 0) === first;
          const px = x + side * 19;
          const top = s.robot({ x: px, dir: side < 0 ? 1 : -1, moving: false }, talks && Math.floor(clock * 5) % 3 === 0 ? BUSY : CALM);
          const up = talks ? Math.floor(clock * 4) % 2 : 0;
          rect(b, ARM, side < 0 ? px + 3 : px - 7, top + 3 - up * 3, 5, 2);
          if (!talks) rect(b, side < 0 ? "#6699ba" : "#9a4640", side < 0 ? px + 7 : px - 9, top + 1, 3, 3);
        }
        rect(b, "#efe4cc", x - 4, FLOOR - 10, 6, 1);
        rect(b, "#79a883", x + 4, FLOOR - 12, 3, 3);
        steam(s, x + 5, FLOOR - 13);
      }
      if (at.tube !== undefined) {
        const x = at.tube;
        lamp(s, x + 10, 24, 40, 0.8);
        if (capsule < 1) {
          rect(g, s.fire.iron(0.75), x + 9, capsule * 26, 4, 4);
          lamp(s, x + 11, capsule * 26, 20, 0.8, s.fire.warm);
        }
        rect(g, capsule > 1 && Math.floor(clock * 5) % 2 && capsule < 1.8 ? s.fire.iron(1) : "#4b4038", x + 10, 30, 2, 1);
      }
      if (at.chair !== undefined) {
        drawCat(b, at.chair + 4, FLOOR - 8, capsule > 1 && capsule < 1.4, clock);
        lamp(s, at.chair + 12, 28, 38, 0.8);
      }
      if (at.books !== undefined) lamp(s, at.books + 18, 20, 44, 0.8);
      if (at.coffee !== undefined) {
        steam(s, at.coffee + 8, FLOOR - 17);
        lamp(s, at.coffee + 10, 26, 34, 0.7);
      }
      if (at.door !== undefined) lanternLight(s, at.door + 35, 20, 50);
      if (at.stairs !== undefined) lamp(s, at.stairs + 24, 18, 44, 0.55);
    },
  };
}

// ---- chronicle: in the clock tower a needle writes the day onto a strip of paper

function chronicle(): PageScene {
  const PIECES = [["gears", 58], ["paper", 112], ["clock", 26], ["desk", 54], ["day", 22], ["sky", 56], ["rolls", 36], ["door", 40], ["stairs", 48]] as const;
  const PAPER = { y: 14, h: 19 };
  let at: ReturnType<typeof arrange<(typeof PIECES)[number][0]>> = {};
  const wheels = layer();
  let turned = -1;
  let paper = { x: 0, end: 0 };
  let needle = 0;
  let gears: { x: number; y: number; r: number; dir: 1 | -1 }[] = [];
  let line: number[] = [];
  let run = 0;
  let level = 0.4;
  let to = 0.6;
  let W = 0;
  const w: Walker = { x: 0, dir: 1, moving: false };
  let goal = 0;
  let rest = 3;
  return {
    wall: stoneWall,
    furnish(g, width) {
      W = width;
      at = arrange(W, PIECES);
      const box = at.gears ?? W - 58;
      // the strip runs right into the machine
      paper = { x: (at.paper ?? box - 119) + 8, end: box };
      needle = paper.end - 12;
      line = Array.from({ length: Math.max(0, needle - paper.x) }, (_, i) => 0.45 + Math.sin(i * 0.11) * 0.22 + Math.sin(i * 0.37) * 0.12);
      turned = -1;
      gears = [{ x: box + 18, y: 15, r: 12, dir: 1 }, { x: box + 35, y: 30, r: 9, dir: -1 }, { x: box + 50, y: 15, r: 10, dir: 1 }];
      const len = paper.end - paper.x;
      rect(g, "#d8cdb8", paper.x, PAPER.y, len, PAPER.h);
      rect(g, "#efe6d2", paper.x, PAPER.y, len, 1);
      rect(g, "#a99e88", paper.x, PAPER.y + PAPER.h - 1, len, 1);
      for (let y = PAPER.y + 4; y < PAPER.y + PAPER.h - 2; y += 5) rect(g, "#c2b69e", paper.x, y, len, 1);
      // the reel it comes from, on a stand, and a trestle halfway
      rect(g, "#5a3b26", paper.x - 1, PAPER.y - 3, 3, FLOOR - PAPER.y + 3);
      rect(g, "#5a3b26", paper.x - 6, FLOOR - 2, 13, 3);
      const mid = Math.round(paper.x + len * 0.46);
      for (let i = 0; i < FLOOR - PAPER.y - PAPER.h; i++) {
        rect(g, "#5a3b26", mid - Math.round(i / 3), PAPER.y + PAPER.h + i, 2, 1);
        rect(g, "#7a5235", mid + 5 + Math.round(i / 3), PAPER.y + PAPER.h + i, 2, 1);
      }
      rect(g, "#8d7a5c", mid - 2, PAPER.y + PAPER.h, 12, 2);
      cordLamp(g, Math.round(paper.x + len * 0.4), 3);
      // the machine
      rect(g, "#4b4240", box, 4, 58, FLOOR - 4);
      rect(g, "#a0918a", box, 4, 58, 1);
      rect(g, "#7b6d67", box, 5, 58, 1);
      rect(g, "#5e5350", box, 6, 4, FLOOR - 6);
      rect(g, "#857670", box, 6, 1, FLOOR - 6);
      rect(g, "#2c2522", box + 6, FLOOR - 5, 16, 3);
      rect(g, "#8d7a5c", needle - 1, 6, 3, PAPER.y + PAPER.h - 2);
      rect(g, "#c7ab7c", needle - 1, 6, 1, PAPER.y + PAPER.h - 2);
      if (at.clock !== undefined) {
        const x = at.clock;
        rect(g, "#563822", x + 2, 9, 20, FLOOR - 9);
        rect(g, "#7a5235", x, 6, 24, 20);
        rect(g, "#99704a", x + 3, 4, 18, 2);
        rect(g, "#99704a", x, FLOOR - 4, 24, 4);
        rect(g, "#1f1510", x + 6, 28, 12, 12);
      }
      if (at.desk !== undefined) {
        table(g, at.desk + 12, FLOOR, 40, 11);
        rect(g, "#8c3f33", at.desk + 38, FLOOR - 13, 9, 2);
        rect(g, "#4f6b5c", at.desk + 39, FLOOR - 15, 8, 2);
        rect(g, "#d8cdb8", at.desk + 33, FLOOR - 15, 2, 4);
      }
      if (at.day !== undefined) {
        calendar(g, at.day + 1, 13, new Date().getDate());
        // a basket for the leaves of the days before
        rect(g, "#8a6a42", at.day + 5, FLOOR - 9, 12, 10);
        for (let i = 0; i < 4; i++) rect(g, "#6b4f2f", at.day + 5, FLOOR - 7 + i * 2, 12, 1);
        rect(g, "#efe6d2", at.day + 7, FLOOR - 11, 4, 2);
        rect(g, "#d8cdb8", at.day + 12, FLOOR - 10, 3, 1);
      }
      if (at.sky !== undefined) {
        disc(g, "#77707c", at.sky + 38, 21, 16);
        disc(g, "#2f2b33", at.sky + 38, 21, 14);
        telescope(g, at.sky, FLOOR);
      }
      if (at.rolls !== undefined) rolls(g, at.rolls, FLOOR);
      if (at.door !== undefined) door(g, at.door, FLOOR);
      if (at.stairs !== undefined) stairs(g, at.stairs, FLOOR);
      w.x = goal = paper.x + 70;
    },
    step(dt) {
      run += dt * 7;
      level += (to - level) * Math.min(1, dt * 1.7);
      if (Math.random() < dt * 0.9) to = rand(0.08, 0.95);
      while (run >= 1) {
        run--;
        line.shift();
        line.push(level);
      }
      // it walks along the strip and reads
      if (go(w, goal, dt, 11) && (rest -= dt) < 0) {
        goal = rand(paper.x + 16, needle - 14);
        rest = rand(3, 7);
      }
    },
    draw(s) {
      const { b, g, clock } = s;
      const now = new Date();
      const yOf = (v: number) => PAPER.y + PAPER.h - 4 - Math.round(v * (PAPER.h - 7));
      // hour marks travel with the paper
      for (let x = needle - (Math.floor(clock * 7) % 24); x > paper.x; x -= 24) rect(b, "#a99e88", x, PAPER.y + 1, 1, PAPER.h - 2);
      line.forEach((v, i) => {
        const y = yOf(v);
        const before = yOf(line[Math.max(0, i - 1)]!);
        const fresh = Math.max(0, 1 - (line.length - i) / 40);
        const top = Math.min(y, before);
        const height = Math.abs(y - before) + 1;
        rect(b, "#b8a88a", paper.x + i, top + height, 1, PAPER.y + PAPER.h - 2 - top - height);
        rect(g, s.fire.iron(0.32 + fresh * 0.6), paper.x + i, top, 1, height);
      });
      glowGone(s, paper.x - 7, PAPER.y - 1, 15, PAPER.h + 2);
      rect(b, "#c9b48e", paper.x - 5, PAPER.y - 1, 11, PAPER.h + 2);
      rect(b, "#efe6d2", paper.x - 3, PAPER.y - 1, 3, PAPER.h + 2);
      for (const y of [PAPER.y - 3, PAPER.y + PAPER.h + 1]) rect(b, "#a57f3a", paper.x - 6, y, 13, 2);
      const tip = yOf(level);
      rect(b, "#cbc2b8", needle, tip - 1, 7, 3);
      rect(b, "#8a817b", needle + 3, tip - 3, 5, 7);
      rect(g, s.fire.iron(1), needle - 1, tip, 2, 1);
      lamp(s, needle, tip, 42, 0.9, s.fire.warm);
      // the wheels move on eight times a second: they are the dearest thing in the picture
      const tick = Math.floor(clock * 8);
      if (tick !== turned) {
        turned = tick;
        wheels.c.width = W;
        wheels.c.height = H;
        for (const wheel of gears) drawGear(wheels.g, wheel.x, wheel.y, wheel.r, (tick / 8) * wheel.dir * (9 / wheel.r) * 0.9);
      }
      b.drawImage(wheels.c, 0, 0);
      rect(g, Math.floor(clock * 2) % 2 ? s.fire.iron(0.8) : "#4b4038", (at.gears ?? 0) + 8, FLOOR - 4, 2, 1);
      lamp(s, (at.gears ?? W) + 32, 20, 62, 1.15);
      cordLight(s, Math.round(paper.x + (paper.end - paper.x) * 0.4), 3, 0.95, 66);
      if (at.clock !== undefined) {
        const x = at.clock + 12;
        dial(b, x, 16, 8, now);
        const swing = Math.sin(clock * 3.1) * 3;
        for (let i = 0; i < 8; i++) rect(b, "#a57f3a", x + (swing * i) / 8, 28 + i, 1, 1);
        disc(b, "#e8c777", Math.round(x + swing), 37, 2);
        lamp(s, x, 20, 42, 0.95);
      }
      if (at.desk !== undefined) {
        const x = at.desk;
        // the writer at its book, by candlelight
        rect(b, "#efe4cc", x + 17, FLOOR - 12, 13, 1);
        rect(b, "#fff8e6", x + 17, FLOOR - 13, 6, 1);
        rect(g, s.fire.iron(0.9), x + 33, FLOOR - 18 + (Math.floor(clock * 7) % 2), 1, 2);
        lamp(s, x + 32, FLOOR - 18, 54, 1.1 + Math.sin(clock * 13) * 0.05, s.fire.warm);
        const top = s.robot({ x: x + 7, dir: 1, moving: false }, Math.floor(clock * 1.7) % 9 === 0 ? null : CALM);
        const stroke = Math.floor(clock * 6) % 4;
        rect(b, ARM, x + 10, top + 3, 6 + (stroke % 3), 2);
        rect(b, "#fff8e6", x + 16 + (stroke % 3), top - 1, 1, 5);
      }
      if (at.day !== undefined) lamp(s, at.day + 11, 22, 36, 0.85);
      if (at.sky !== undefined) {
        drawSky(s, at.sky + 25, 8, 27, 27, now, (y) => Math.sqrt(Math.max(0, 182 - (y - 13) ** 2)));
        rect(g, "#4b4650", at.sky + 38, 8, 1, 27);
        rect(g, "#4b4650", at.sky + 25, 21, 27, 1);
        // the end of the telescope stands before the window
        glowGone(s, at.sky + 24, 18, 4, 7);
        lamp(s, at.sky + 14, FLOOR - 14, 34, 0.7);
      }
      if (at.rolls !== undefined) lamp(s, at.rolls + 17, 24, 42, 0.8);
      if (at.door !== undefined) lanternLight(s, at.door + 35, 20, 50);
      if (at.stairs !== undefined) lamp(s, at.stairs + 24, 18, 44, 0.55);
      const top = s.robot(w, Math.floor(clock * 2) % 9 === 0 ? null : CALM, FLOOR + 5);
      const x = Math.round(w.x);
      // a magnifying glass
      rect(b, ARM, w.dir > 0 ? x + 3 : x - 7, top + 1, 4, 2);
      disc(b, "#d9a441", w.dir > 0 ? x + 9 : x - 10, top - 1, 2);
      disc(b, "#c4d8e4", w.dir > 0 ? x + 9 : x - 10, top - 1, 1);
      lamp(s, x, FLOOR - 4, 38, 0.8);
    },
  };
}

function drawGear(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, turn: number) {
  const teeth = Math.round(r * 1.1);
  for (let y = -r - 1; y <= r + 1; y++)
    for (let x = -r - 1; x <= r + 1; x++) {
      const d = Math.hypot(x, y);
      const a = Math.atan2(y, x) - turn;
      if (d > (Math.cos(a * teeth) > 0 ? r + 1 : r - 1) || (d > 3 && d < r - 4 && Math.cos(a * 4) < 0.55)) continue;
      rect(g, d < 1.5 ? "#2c2522" : d > r - 2.5 ? "#d9a441" : x + y < 0 ? "#b98a3a" : "#96702f", cx + x, cy + y, 1, 1);
    }
}

/** What shines always lies over what is lit; where something stands in front of it, the shine has to go. */
function glowGone(s: Stage, x: number, y: number, w: number, h: number) {
  s.g.clearRect(x, y, w, h);
}

const ROOMS: Record<PageRoom, () => PageScene> = { start, store, desks, chronicle };

export function pageScene(canvas: HTMLCanvasElement, name: PageRoom, zoom: number): Picture {
  const screen = canvas.getContext("2d")!;
  const body = layer();
  const glow = layer();
  const wall = layer();
  const scene = ROOMS[name]();
  const pointer = { x: -99, y: -99, i: 0, to: 0 };
  let W = 0;
  let clock = 0;

  const size = () => {
    canvas.style.height = `${H * zoom}px`;
    const next = Math.ceil((canvas.clientWidth || 1) / zoom);
    if (next === W) return;
    W = next;
    for (const c of [canvas, body.c, glow.c, wall.c]) {
      c.width = W;
      c.height = H;
    }
    scene.wall(wall.g, W, H, FLOOR);
    scene.furnish(wall.g, W);
  };
  const ink = inks(canvas);
  const step = (dt: number) => {
    clock += dt;
    pointer.i += (pointer.to - pointer.i) * Math.min(1, dt * 6);
    scene.step(dt);
  };
  const draw = () => {
    const { color, back } = ink();
    const lights: Light[] = [];
    body.g.drawImage(wall.c, 0, 0);
    glow.g.clearRect(0, 0, W, H);
    scene.draw({
      W,
      clock,
      b: body.g,
      g: glow.g,
      fire: heat(color),
      lights,
      robot: (w, eye = CALM, y = GROUND) => robotBody(body, glow, { x: Math.round(w.x), y, dir: w.dir, pace: w.moving ? Math.floor(clock * 9) % 4 : null, bob: w.moving ? 0 : Math.floor(clock * 1.3) % 2, eye }),
    });
    // a little light everywhere on the side where things happen, so the room stays one
    lights.push({ x: W * 0.78, y: 24, r: W * 0.7, i: 0.42, c: [236, 214, 196] });
    if (pointer.i > 0.02) lights.push({ x: pointer.x, y: pointer.y, r: 40, i: pointer.i, c: [255, 226, 186] });
    lightUp(screen, body, glow, lights, back, () => 1);
  };

  size();
  for (let i = 0; i < 40; i++) step(1 / 24);
  draw();
  return picture(canvas, { size, step, draw, scale: () => zoom, pointer });
}
