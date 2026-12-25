import { blend, css, drawCat, heat, layer, lightUp, paintBricks, PIECE_COLORS, PIECES, play, rand, rect, rgb, robotBody, seeded, sprite, type Light, type RGB } from "./pixel-stage";

/**
 * The other rooms of the smithy, one behind the title of every page: the library (docs), the gauge room (live
 * stats), the hall of finished pieces (what's new), the loading bay (download) and the empty cellar (not found).
 * Drawn and lit like the smithy itself. The left half stays dark for the title; on narrow screens the room is all.
 */

export type Room = "library" | "gauges" | "hall" | "dock" | "cellar";

const H = 84;
const FLOOR = 71;

interface Walker {
  x: number;
  dir: 1 | -1;
  moving: boolean;
}

interface Stage {
  W: number;
  /** where the furnished part begins and ends */
  from: number;
  to: number;
  clock: number;
  /** body layer: lit by the lights */
  b: CanvasRenderingContext2D;
  /** shines by itself */
  g: CanvasRenderingContext2D;
  fire: ReturnType<typeof heat>;
  lights: Light[];
  robot(w: Walker, eye?: string | null, y?: number): number;
}

interface RoomScene {
  /** what never moves, once per size */
  furnish(g: CanvasRenderingContext2D, W: number, from: number, to: number): void;
  step(dt: number, clock: number): void;
  draw(s: Stage): void;
}

const LAMP: RGB = [255, 214, 160];
const CALM = "#8fd6c0";

const go = (w: Walker, to: number, dt: number, speed = 26) => {
  const d = to - w.x;
  w.moving = Math.abs(d) >= 0.5;
  if (w.moving) w.dir = d > 0 ? 1 : -1;
  w.x += Math.sign(d) * Math.min(Math.abs(d), speed * dt);
  return !w.moving;
};

function chainLamp(g: CanvasRenderingContext2D, x: number, y: number) {
  for (let i = 0; i < y; i += 2) rect(g, "#6b5a4f", x, i, 1, 1);
  rect(g, "#8d7a5c", x - 2, y, 5, 1);
  rect(g, "#3b2f26", x - 3, y + 1, 7, 7);
  rect(g, "#8d7a5c", x - 3, y + 8, 7, 1);
}
function lampLight(s: Stage, x: number, y: number, i = 1, r = 74) {
  const on = Math.sin(s.clock * 6 + x) > -0.93;
  rect(s.g, css(on ? blend(s.fire.hot, s.fire.white, 0.4) : s.fire.hot), x - 2, y + 2, 5, 5);
  rect(s.b, "#3b2f26", x, y + 2, 1, 5);
  s.lights.push({ x, y: y + 6, r, i: on ? i : i * 0.92, c: LAMP });
}

// ---- library: shelves full of books, a desk, a robot that looks things up

const SPINES = ["#8c3f33", "#a9643b", "#4f6b5c", "#3f5670", "#b08d4c", "#6d5a7a", "#7f8a86", "#c9b48e", "#5d3b2c"];

function library(): RoomScene {
  const SHELF_W = 44;
  const LEVELS = [22, 34, 46, 58];
  let shelves: number[] = [];
  let desk = 0;
  const w: Walker = { x: 0, dir: 1, moving: false };
  let state: "read" | "go" | "take" | "back" | "put" = "read";
  let t = 0;
  let slot = { x: 0, y: 0, c: SPINES[0]! };
  let gap: typeof slot | null = null;
  let pile = 2;
  let awake = 0;
  let cat = 0;
  const dust = Array.from({ length: 16 }, () => ({ x: rand(0, 1), y: rand(0, 1), v: rand(1, 3) }));
  return {
    furnish(g, W, from, to) {
      const count = Math.max(1, Math.min(4, Math.floor((to - from - 46) / (SHELF_W + 5))));
      shelves = Array.from({ length: count }, (_, i) => to - (count - i) * (SHELF_W + 5));
      desk = shelves[0]! - 40;
      w.x = desk + 27;
      const r = seeded(11);
      for (const x of shelves) {
        rect(g, "#3a261a", x, 9, SHELF_W, FLOOR - 9);
        rect(g, "#7a5235", x - 1, 7, SHELF_W + 2, 3);
        rect(g, "#99704a", x - 1, 7, SHELF_W + 2, 1);
        rect(g, "#6f4a2f", x, 10, 2, FLOOR - 10);
        rect(g, "#563822", x + SHELF_W - 2, 10, 2, FLOOR - 10);
        for (const y of LEVELS) {
          for (let bx = x + 3; bx < x + SHELF_W - 4; ) {
            const bw = r() > 0.7 ? 3 : 2;
            const bh = 6 + Math.floor(r() * 4);
            if (r() > 0.1) {
              const c = SPINES[Math.floor(r() * SPINES.length)]!;
              rect(g, c, bx, y - bh, bw, bh);
              if (r() > 0.45) rect(g, "#e2cfa0", bx, y - bh + 2, bw, 1);
            }
            bx += bw;
          }
          rect(g, "#8a5f3d", x + 2, y, SHELF_W - 4, 2);
          rect(g, "#4a2f1e", x + 2, y + 2, SHELF_W - 4, 1);
        }
      }
      // a ladder against the last shelf
      const l = shelves.at(-1)! + 26;
      for (let y = 12; y < FLOOR; y++) {
        rect(g, "#a87b4f", l + Math.round((FLOOR - y) / 9), y, 1, 1);
        rect(g, "#7d5836", l + 8 + Math.round((FLOOR - y) / 9), y, 1, 1);
        if (y % 6 === 0) rect(g, "#a87b4f", l + Math.round((FLOOR - y) / 9), y, 9, 1);
      }
      // desk
      rect(g, "#99704a", desk - 2, FLOOR - 15, 26, 1);
      rect(g, "#7a5235", desk - 2, FLOOR - 14, 26, 2);
      rect(g, "#563822", desk, FLOOR - 12, 3, 12);
      rect(g, "#563822", desk + 19, FLOOR - 12, 3, 12);
      // a plan on the wall: the anvil of the mark
      const p = desk - 4;
      rect(g, "#c9b48e", p, 18, 25, 18);
      rect(g, "#a8926c", p, 35, 25, 1);
      sprite(g, ["..xxxxxxxxxxx.", "xxxxxxxxxxxxxx", ".xxxxxxxxxxxx.", "...xxxxxxxx...", ".....xxxx.....", ".....xxxx.....", "...xxxxxxxx...", "..xxxxxxxxxx.."], { x: "#7b4a35" }, p + 5, 22);
      cat = shelves[Math.min(1, count - 1)]! + 14;
      for (const x of shelves) chainLamp(g, x - 3, 3);
      void W;
    },
    step(dt) {
      t += dt;
      awake = awake > 0 ? awake - dt : Math.random() < dt / 12 ? 2.4 : 0;
      for (const d of dust) {
        d.y -= (d.v * dt) / 60;
        if (d.y < 0) d.y = 1;
      }
      if (state === "read" && t > 3.4) {
        const shelf = shelves[Math.floor(rand(0, shelves.length))]!;
        slot = { x: shelf + 6 + Math.floor(rand(0, SHELF_W - 14)), y: LEVELS[2 + Math.floor(rand(0, 2))]!, c: SPINES[Math.floor(rand(0, SPINES.length))]! };
        state = "go";
      } else if (state === "go" && go(w, slot.x - 5, dt)) {
        state = "take";
        w.dir = 1;
        t = 0;
      } else if (state === "take" && t > 0.8) {
        gap = slot;
        state = "back";
      } else if (state === "back" && go(w, desk + 27, dt)) {
        state = "put";
        w.dir = -1;
        t = 0;
      } else if (state === "put" && t > 0.4) {
        pile = pile >= 4 ? 1 : pile + 1;
        state = "read";
        t = 0;
      }
    },
    draw(s) {
      const { b, g, clock } = s;
      for (const x of shelves) lampLight(s, x - 3, 3, 1.05, 80);
      s.lights.push({ x: s.to - 4, y: 26, r: 64, i: 0.7, c: LAMP });
      drawCat(b, cat, 8, awake > 0, clock);
      if (gap) rect(b, "#24160f", gap.x, gap.y - 8, 3, 8);
      // books on the desk, an open one with a page that turns, a candle
      for (let i = 0; i < pile; i++) rect(b, SPINES[(i * 3 + 1) % SPINES.length]!, desk + (i % 2), FLOOR - 17 - i * 2, 9, 2);
      rect(b, "#efe4cc", desk + 12, FLOOR - 16, 9, 1);
      const turn = state === "read" ? Math.floor(clock * 5) % 9 : 9;
      if (turn < 3) rect(b, "#fff8e6", desk + 18 - turn * 2, FLOOR - 18, 1, 2);
      rect(b, "#d8cdb8", desk + 23, FLOOR - 19, 2, 4);
      rect(g, s.fire.iron(0.9), desk + 23, FLOOR - 22 + (Math.floor(clock * 7) % 2), 1, 2);
      s.lights.push({ x: desk + 22, y: FLOOR - 22, r: 62, i: 1.15 + Math.sin(clock * 13) * 0.05, c: s.fire.warm });
      const blink = Math.floor(clock * 3) % 13 === 0;
      if (state === "read") w.dir = -1;
      const top = s.robot(w, blink ? null : CALM);
      const x = Math.round(w.x);
      if (state === "take") {
        rect(b, "#b9b1a8", x + 3, top - 5, 2, 8);
        rect(b, slot.c, x + 4, top - 12, 3, 8);
      } else if (state === "back" || state === "put") {
        rect(b, "#b9b1a8", x - 9, top + 3, 6, 2);
        rect(b, slot.c, x - 11, top - 3, 8, 6);
        rect(b, "#efe4cc", x - 11, top + 2, 8, 1);
      } else rect(b, "#b9b1a8", state === "read" ? x - 8 : x - 1, top + (state === "read" ? 3 : 2), state === "read" ? 6 : 2, state === "read" ? 2 : 5);
      // dust in the light
      for (const d of dust) if (Math.sin(clock + d.x * 40) > -0.2) rect(g, "#6d5a45", desk - 8 + d.x * (s.to - desk), 14 + d.y * 48 + Math.sin(clock * 0.6 + d.x * 20) * 2, 1, 1);
    },
  };
}

// ---- gauge room: columns of molten metal that rise and fall, dials, a robot at the valves

function gauges(): RoomScene {
  let tubes: { x: number; v: number; to: number }[] = [];
  let dials: { x: number; y: number; v: number; to: number }[] = [];
  const w: Walker = { x: 0, dir: 1, moving: false };
  let at = 0;
  let state: "go" | "turn" = "go";
  let t = 0;
  let steam: { x: number; y: number; life: number }[] = [];
  const TOP = 24;
  const TALL = FLOOR - 10 - TOP;
  return {
    furnish(g, _W, from, to) {
      const count = Math.max(4, Math.min(11, Math.floor((to - from) / 17)));
      const step = (to - from) / count;
      tubes = Array.from({ length: count }, (_, i) => {
        const v = 0.25 + 0.6 * ((i + 1) / count) * rand(0.7, 1);
        return { x: Math.round(from + step * i + step / 2) - 4, v, to: v };
      });
      dials = [0.2, 0.52, 0.84].map((k) => ({ x: Math.round(from + (to - from) * k), y: 10, v: rand(0.2, 0.8), to: rand(0.2, 0.9) }));
      // a narrower room has fewer of them
      at = Math.min(at, count - 1);
      w.x = tubes[0]!.x;
      // the pipe that feeds them all, from the dark
      rect(g, "#6a5a4c", 0, FLOOR - 7, to + 8, 4);
      rect(g, "#a08a6d", 0, FLOOR - 7, to + 8, 1);
      rect(g, "#43372e", 0, FLOOR - 4, to + 8, 1);
      for (let x = 12; x < to; x += 38) rect(g, "#8d7a5c", x, FLOOR - 8, 3, 6);
      for (const d of dials) {
        rect(g, "#6a5a4c", d.x - 1, 0, 2, d.y);
        for (let y = -7; y <= 7; y++) {
          const half = Math.round(Math.sqrt(49 - y * y));
          rect(g, "#a08a6d", d.x - half, d.y + y, half * 2 + 1, 1);
          const inner = Math.abs(y) < 6 ? Math.round(Math.sqrt(32 - y * y)) : 0;
          if (inner) rect(g, "#e9dfcc", d.x - inner, d.y + y, inner * 2 + 1, 1);
        }
        for (const [dx, dy] of [[-4, 1], [-3, -3], [0, -5], [3, -3], [4, 1]] as const) rect(g, "#6b4427", d.x + dx, d.y + dy, 1, 1);
      }
      for (const { x } of tubes) {
        rect(g, "#2c2522", x - 1, TOP - 1, 10, TALL + 2);
        rect(g, "#8d7a5c", x - 2, TOP - 3, 12, 2);
        rect(g, "#8d7a5c", x - 2, TOP + TALL, 12, 3);
        rect(g, "#c7ab7c", x - 2, TOP - 3, 12, 1);
        for (let y = TOP + 4; y < TOP + TALL; y += 6) rect(g, "#a08a6d", x + 9, y, 2, 1);
      }
    },
    step(dt) {
      t += dt;
      const tube = tubes[at]!;
      if (state === "go" && go(w, tube.x - 5, dt, 30)) {
        state = "turn";
        w.dir = 1;
        t = 0;
        tube.to = rand(0.25, 0.98);
        dials.forEach((d) => (d.to = rand(0.1, 0.95)));
        for (let i = 0; i < 5; i++) steam.push({ x: tube.x + 4 + rand(-2, 2), y: TOP - 4, life: rand(0.5, 1.3) });
      } else if (state === "turn" && t > 1.5) {
        state = "go";
        at = (at + 1 + Math.floor(rand(0, tubes.length - 1))) % tubes.length;
      }
      // the others drift a little: nothing here stands still
      for (const u of tubes) {
        if (Math.random() < dt / 5) u.to = Math.min(0.98, Math.max(0.2, u.to + rand(-0.14, 0.14)));
        u.v += (u.to - u.v) * Math.min(1, dt * 1.6);
      }
      for (const d of dials) d.v += (d.to - d.v) * Math.min(1, dt * 3) + rand(-0.01, 0.01);
      for (const p of steam) {
        p.y -= 9 * dt;
        p.life -= dt;
      }
      steam = steam.filter((p) => p.life > 0);
    },
    draw(s) {
      const { b, g, clock } = s;
      tubes.forEach((u, i) => {
        const full = Math.round(u.v * TALL);
        for (let y = 0; y < full; y++) {
          // brighter towards the surface, with slow bubbles
          const h = 0.3 + 0.55 * (y / TALL) + (y >= full - 1 ? 0.3 : 0);
          rect(g, s.fire.iron(h), u.x, TOP + TALL - 1 - y, 8, 1);
        }
        const bubble = (clock * 9 + i * 11) % Math.max(4, full);
        rect(g, s.fire.iron(1), u.x + 2 + (i % 4), TOP + TALL - 1 - bubble, 1, 1);
        if (i % 2 === 0) s.lights.push({ x: u.x + 4, y: TOP + TALL - full / 2, r: 44 + full * 0.5, i: 0.5 + u.v * 0.45, c: s.fire.warm });
      });
      for (const d of dials) {
        const a = Math.PI * (1.1 + d.v * 0.8);
        for (let i = 0; i < 5; i++) rect(b, "#8c2f1e", d.x + Math.cos(a) * i, d.y + Math.sin(a) * i, 1, 1);
        s.lights.push({ x: d.x, y: d.y + 2, r: 26, i: 0.75, c: LAMP });
      }
      for (const p of steam) rect(g, p.life > 0.6 ? "#a8a19a" : "#5d5853", p.x + Math.sin(p.life * 7), p.y, 2, 1);
      const top = s.robot(w, state === "turn" ? "#ffd166" : CALM);
      const x = Math.round(w.x);
      if (state === "turn") {
        // the wheel of the valve
        rect(b, "#b9b1a8", x + 3, top + 3, 5, 2);
        const k = Math.floor(clock * 8) % 2;
        sprite(b, k ? [".rrr.", "r.r.r", "rrrrr", "r.r.r", ".rrr."] : [".rrr.", "rr.rr", "r.r.r", "rr.rr", ".rrr."], { r: "#c2452d" }, x + 7, top + 1);
      } else rect(b, "#b9b1a8", w.dir > 0 ? x - 1 : x, top + 2, 2, 5);
    },
  };
}

// ---- hall: every finished piece hangs here, and there is always a new one

function hall(): RoomScene {
  const GAP = 13;
  let slots = 0;
  let start = 0;
  let end = 0;
  let hung: { piece: number; swing: number }[] = [];
  const w: Walker = { x: 0, dir: -1, moving: false };
  let state: "bring" | "hang" | "leave" | "away" = "bring";
  let t = 0;
  let piece = 0;
  let lamps: number[] = [];
  return {
    furnish(g, _W, from, to) {
      slots = Math.max(5, Math.floor((to - from - 14) / GAP));
      start = from + 4;
      end = to + 8;
      hung = Array.from({ length: slots - 1 }, (_, i) => ({ piece: (i * 3 + 1) % PIECES.length, swing: 0 }));
      w.x = end;
      const len = slots * GAP + 6;
      for (const y of [24]) {
        rect(g, "#6f4a2f", start, y, len, 4);
        rect(g, "#99704a", start, y, len, 1);
        rect(g, "#43291a", start, y + 3, len, 1);
      }
      for (let x = start + 2; x < start + len; x += Math.round(len / 3) - 2) {
        rect(g, "#5a3b26", x, 28, 3, FLOOR - 28);
        rect(g, "#7a5235", x, 28, 1, FLOOR - 28);
        rect(g, "#5a3b26", x, 0, 3, 24);
      }
      for (let i = 0; i < slots; i++) {
        const x = start + 7 + i * GAP;
        rect(g, "#b3aba3", x, 28, 1, 2);
        // a brass plate with the version below every hook
        rect(g, "#a57f3a", x - 3, 48, 7, 3);
        rect(g, "#d9b35f", x - 3, 48, 7, 1);
      }
      lamps = Array.from({ length: Math.max(2, Math.round(len / 48)) }, (_, i, a = Math.max(2, Math.round(len / 48))) => Math.round(start + (len * (i + 0.5)) / a));
      for (const x of lamps) chainLamp(g, x, 5);
    },
    step(dt) {
      t += dt;
      const target = start + 7 + Math.min(hung.length, slots - 1) * GAP;
      if (state === "bring" && go(w, target - 4, dt, 28)) {
        state = "hang";
        t = 0;
      } else if (state === "hang" && t > 0.7) {
        hung.push({ piece, swing: 1 });
        state = "leave";
        t = 0;
      } else if (state === "leave" && t > 0.9 && go(w, end + 14, dt, 28)) {
        state = "away";
        t = 0;
      } else if (state === "away" && t > 1.1) {
        // the oldest makes room, everything moves up by one hook
        hung = hung.slice(-(slots - 1)).map((h) => ({ ...h, swing: 0.5 }));
        if (hung.length >= slots) hung.shift();
        piece = Math.floor(rand(0, PIECES.length));
        state = "bring";
      }
      for (const h of hung) h.swing = Math.max(0, h.swing - dt * 0.6);
    },
    draw(s) {
      const { b, clock } = s;
      for (const x of lamps) lampLight(s, x, 5, 1.1, 78);
      hung.forEach((h, i) => sprite(b, PIECES[h.piece]!, PIECE_COLORS, start + 5 + i * GAP + Math.round(Math.sin(clock * 9) * h.swing * 2), 30));
      const top = s.robot(w, state === "hang" || state === "leave" ? "#ffd166" : CALM);
      const x = Math.round(w.x);
      if (state === "bring") {
        rect(b, "#b9b1a8", x - 8, top + 1, 6, 2);
        sprite(b, PIECES[piece]!, PIECE_COLORS, x - 12, top - 6);
      } else if (state === "hang") {
        const up = Math.min(1, t / 0.5);
        rect(b, "#b9b1a8", x + 3, top - 6 * up, 2, 8);
        sprite(b, PIECES[piece]!, PIECE_COLORS, x + 2, Math.round(top - 6 - (top - 36) * up));
      } else rect(b, "#b9b1a8", w.dir > 0 ? x - 1 : x, top + 2, 2, 5);
      s.lights.push({ x: w.x, y: FLOOR - 14, r: 34, i: 0.45, c: [200, 214, 214] });
    },
  };
}

// ---- loading bay: crates come along a belt, get the stamp and go down the glowing shaft

function dock(): RoomScene {
  let from = 0;
  let to = 0;
  let shaft = 0;
  let press = 0;
  let crates: { x: number; y: number; stamped: boolean; vy: number }[] = [];
  let sparks: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  let next = 0;
  let down = 0;
  const w: Walker = { x: 0, dir: 1, moving: false };
  const BELT = FLOOR - 12;
  const SPEED = 15;
  return {
    furnish(g, _W, f, t) {
      from = f;
      to = t + 12;
      shaft = f + 8;
      press = Math.round(f + (t - f) * 0.52);
      w.x = press + 17;
      crates = [0, 1, 2, 3].map((i) => ({ x: shaft + 38 + i * 34, y: BELT - 11, stamped: shaft + 38 + i * 34 < press, vy: 0 }));
      next = 1.6;
      // belt on legs
      rect(g, "#3b332f", shaft + 24, BELT, to - shaft, 4);
      rect(g, "#6d625b", shaft + 24, BELT, to - shaft, 1);
      for (let x = shaft + 30; x < to; x += 26) {
        rect(g, "#5a4a3f", x, BELT + 4, 3, FLOOR - BELT - 4);
        rect(g, "#7a6656", x, BELT + 4, 1, FLOOR - BELT - 4);
      }
      // the shaft: a frame in the floor with a sign above it
      rect(g, "#7b6d67", shaft - 3, FLOOR - 4, 27, 4);
      rect(g, "#a0918a", shaft - 3, FLOOR - 4, 27, 1);
      rect(g, "#120c0a", shaft, FLOOR - 3, 21, H - FLOOR + 3);
      rect(g, "#4b4240", shaft + 2, 12, 17, 19);
      rect(g, "#8d7a5c", shaft + 2, 12, 17, 1);
      for (let y = 0; y < 12; y += 2) rect(g, "#6b5a4f", shaft + 10, y, 1, 1);
      // press: a frame over the belt
      for (const x of [press - 12, press + 9]) {
        rect(g, "#5e5350", x, 14, 4, BELT - 14);
        rect(g, "#857670", x, 14, 1, BELT - 14);
      }
      rect(g, "#6c5f5a", press - 13, 10, 27, 6);
      rect(g, "#8f817a", press - 13, 10, 27, 1);
      chainLamp(g, Math.round((press + to) / 2), 8);
    },
    step(dt) {
      next -= dt;
      const ready = crates.find((c) => !c.stamped && c.x + 6 <= press);
      const before = down;
      if (ready && down === 0) down = 0.001;
      if (down > 0) {
        down += dt * 2.6;
        // it lands: the stamp glows, sparks fly
        if (before < 1 && down >= 1 && ready) {
          ready.stamped = true;
          for (let i = 0; i < 16; i++) sparks.push({ x: press, y: BELT - 11, vx: rand(-52, 52), vy: rand(-50, -8), life: rand(0.25, 0.7) });
        }
        if (down >= 2) down = 0;
      }
      const halted = down > 0;
      for (const c of crates) {
        if (c.x > shaft + 6) c.x -= halted ? 0 : SPEED * dt;
        if (c.x <= shaft + 14) {
          c.x = Math.max(shaft + 4, c.x - 12 * dt);
          c.vy += 150 * dt;
          c.y += c.vy * dt;
        }
      }
      crates = crates.filter((c) => c.y < H + 4);
      const last = Math.max(...crates.map((c) => c.x), 0);
      if (next <= 0 && last < to - 26) {
        crates.push({ x: to + 4, y: BELT - 11, stamped: false, vy: 0 });
        next = 0.4;
      }
      for (const p of sparks) {
        p.vy += 190 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
      }
      sparks = sparks.filter((p) => p.life > 0);
    },
    draw(s) {
      const { b, g, clock } = s;
      const head = down === 0 ? 0 : down < 1 ? down ** 3 : 2 - down;
      // glow out of the shaft, and the arrow of the sign
      const pulse = Math.floor(clock * 3) % 4;
      for (let y = 0; y < H - FLOOR + 2; y++) rect(g, s.fire.iron(0.25 + y / 14), shaft, FLOOR - 2 + y, 21, 1);
      ["...xx...", "...xx...", "...xx...", "x..xx..x", "xx.xx.xx", ".xxxxxx.", "..xxxx..", "...xx..."].forEach((row, j) => sprite(g, [row], { x: s.fire.iron(j < pulse * 2 || pulse === 3 ? 0.85 : 0.35) }, shaft + 6, 18 + j));
      s.lights.push({ x: shaft + 10, y: FLOOR + 2, r: 62, i: 1.25, c: s.fire.warm }, { x: shaft + 10, y: 22, r: 34, i: 0.8, c: s.fire.warm });
      // the belt runs
      const run = down > 0 ? 0 : Math.floor(clock * SPEED);
      for (let x = shaft + 26 - (run % 6) + 6; x < s.to + 12; x += 6) rect(b, "#8b7d74", x, BELT + 2, 2, 1);
      for (const c of crates) {
        rect(b, "#5d3d28", c.x, c.y, 13, 11);
        rect(b, "#a9784a", c.x + 1, c.y + 1, 11, 9);
        rect(b, "#c4925f", c.x + 1, c.y + 1, 11, 1);
        rect(b, "#7a5235", c.x + 1, c.y + 5, 11, 1);
        if (c.stamped) sprite(g, ["xxxxx", ".xxx.", "..x..", ".xxx."], { x: s.fire.iron(0.6) }, Math.round(c.x) + 4, Math.round(c.y) + 3);
      }
      const y = 16 + Math.round(head * (BELT - 11 - 24));
      rect(b, "#cbc2b8", press - 1, 14, 3, y - 12);
      rect(b, "#8a817b", press - 7, y, 14, 6);
      rect(b, "#ddd4ca", press - 7, y, 14, 1);
      rect(g, s.fire.iron(0.55 + head * 0.4), press - 5, y + 6, 10, 2);
      s.lights.push({ x: press, y: y + 6, r: 50 + head * 24, i: 0.8 + head * 0.6, c: s.fire.warm });
      const x = Math.round((press + s.to + 12) / 2);
      lampLight(s, x, 8, 1.25, 92);
      s.lights.push({ x: w.x, y: FLOOR - 8, r: 46, i: 0.8, c: LAMP });
      for (const c of crates) if (c.stamped) s.lights.push({ x: c.x + 6, y: c.y + 5, r: 26, i: 0.6, c: s.fire.warm });
      // the one at the lever stands in front of the belt
      w.dir = -1;
      const top = s.robot(w, down > 0 ? s.fire.iron(0.6) : CALM, FLOOR + 5);
      rect(b, "#8d7a5c", press + 9, FLOOR - 9, 1, 14);
      const pull = down > 0 && down < 1.4;
      rect(b, "#c2452d", press + (pull ? 6 : 9), FLOOR - (pull ? 9 : 12), pull ? 4 : 2, pull ? 2 : 4);
      rect(b, "#b9b1a8", press + 10, top + (pull ? 5 : 2), 5, 2);
      for (const p of sparks) rect(g, s.fire.iron(0.35 + p.life), p.x, p.y, 1, 1);
      void from;
    },
  };
}

// ---- cellar: nothing here, and somebody with a lantern who looks for it

function cellar(): RoomScene {
  const w: Walker = { x: 30, dir: 1, moving: true };
  let to = 100;
  let wait = 0;
  let W = 0;
  return {
    furnish(_g, width) {
      W = width;
      w.x = W * 0.3;
      to = W * 0.7;
    },
    step(dt) {
      if (wait > 0) {
        wait -= dt;
        w.moving = false;
        if (wait <= 0) to = rand(W * 0.12, W * 0.88);
      } else if (go(w, to, dt, 20)) wait = 1.6;
    },
    draw(s) {
      const top = s.robot(w, wait > 0 && Math.floor(s.clock * 4) % 5 === 0 ? null : "#ffd166");
      const x = Math.round(w.x);
      const d = w.dir;
      rect(s.b, "#b9b1a8", d > 0 ? x + 3 : x - 9, top + 1, 6, 2);
      const lx = d > 0 ? x + 8 : x - 12;
      rect(s.b, "#8d7a5c", lx, top + 2, 5, 1);
      rect(s.g, s.fire.iron(0.9), lx + 1, top + 3, 3, 4);
      rect(s.b, "#8d7a5c", lx, top + 7, 5, 1);
      s.lights.push({ x: lx + 2, y: top + 5, r: 70, i: 1.35, c: LAMP });
    },
  };
}

const ROOMS: Record<Room, () => RoomScene> = { library, gauges, hall, dock, cellar };

/** `zoom` fixes the size of a pixel (the desktop app); without it the picture grows with its width. */
export function room(canvas: HTMLCanvasElement, name: Room, still: boolean, zoom?: number): () => void {
  const screen = canvas.getContext("2d")!;
  const body = layer();
  const glow = layer();
  const wall = layer();
  const scene = ROOMS[name]();
  const pointer = { x: -99, y: -99, i: 0, to: 0 };
  let W = 0;
  let scale = 4;
  let from = 0;
  let to = 0;
  let clock = 0;

  const size = () => {
    const width = canvas.clientWidth || 1;
    scale = zoom ?? Math.min(6, Math.max(3, Math.round(width / 350)));
    const next = Math.ceil(width / scale);
    canvas.style.height = `${H * scale}px`;
    if (next === W) return;
    W = next;
    for (const c of [canvas, body.c, glow.c, wall.c]) {
      c.width = W;
      c.height = H;
    }
    // the furniture ends with the text column of the page, and begins where its title ends
    const huge = width >= 2200;
    const column = (huge ? 1640 : 1280) / scale;
    const margin = Math.max(6, (W - column) / 2);
    const wide = width > 900;
    to = Math.round(wide ? W - margin - 4 : W - 6);
    from = Math.round(wide ? margin + Math.min(column, W - margin * 2) * (huge ? 0.52 : 0.46) : 6);
    paintBricks(wall.g, W, H, FLOOR);
    scene.furnish(wall.g, W, from, to);
  };
  const step = (dt: number) => {
    clock += dt;
    pointer.i += (pointer.to - pointer.i) * Math.min(1, dt * 6);
    scene.step(dt, clock);
  };
  const draw = () => {
    const style = getComputedStyle(canvas);
    const lights: Light[] = [];
    body.g.drawImage(wall.c, 0, 0);
    glow.g.clearRect(0, 0, W, H);
    scene.draw({
      W,
      from,
      to,
      clock,
      b: body.g,
      g: glow.g,
      fire: heat(rgb(style.color)),
      lights,
      robot: (w, eye = CALM, y = FLOOR + 3) => robotBody(body, glow, { x: Math.round(w.x), y, dir: w.dir, pace: w.moving ? Math.floor(clock * 9) % 4 : null, bob: w.moving ? 0 : Math.floor(clock * 1.3) % 2, eye }),
    });
    if (pointer.i > 0.02) lights.push({ x: pointer.x, y: pointer.y, r: 46, i: pointer.i, c: [255, 226, 186] });
    lightUp(screen, body, glow, lights, rgb(style.backgroundColor), (y) => Math.min(1, (y + 6) / 20) * Math.min(1, (H - y) / 6));
  };

  size();
  for (let i = 0; i < 40; i++) step(1 / 24);
  draw();
  return play(canvas, { size, step, draw, scale: () => scale, pointer }, still);
}
