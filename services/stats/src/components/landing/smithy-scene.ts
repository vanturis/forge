/**
 * The smithy of the start page: a pixel drawing that lives. An order falls in as a slip of paper, a robot fetches
 * iron from the furnace, hammers it on an anvil shaped like the FORGE mark, sometimes raises its hand to ask, and
 * hangs the piece on the rack: that is a commit. Everything is drawn here, in whole pixels of a small picture
 * that is scaled up. It is lit pixel by pixel: the wall shows only where fire, hot iron or the pointer lights it.
 */

import { blend, css, drawCat, FPS, heat, layer, lightUp, paintBricks, PIECE_COLORS, PIECES, play, rand, rect, rgb, robotBody, sprite, type Light } from "./pixel-stage";

/** Height of the picture in its own pixels, and where the floor begins. */
const H = 116;
const FLOOR = 101;

interface Robot {
  id: number;
  home: number;
  x: number;
  dir: 1 | -1;
  state: "idle" | "called" | "fetch" | "carry" | "work" | "ask" | "deliver" | "back";
  t: number;
  hits: number;
  need: number;
  piece: number;
  flash: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

/** `zoom` fixes the size of a pixel (the desktop app); without it the picture grows with its width. */
export function smithy(canvas: HTMLCanvasElement, still: boolean, zoom?: number): () => void {
  const screen = canvas.getContext("2d")!;
  // what is lit, and what shines by itself
  const body = layer();
  const glow = layer();
  const wall = layer();

  let W = 0;
  let scale = 4;
  let furnace = 0;
  let rack = { x: 0, slots: 5 };
  let robots: Robot[] = [];
  let hung: { piece: number; swing: number }[] = [];
  let slips: { x: number; y: number; robot: Robot }[] = [];
  let sparks: Spark[] = [];
  let pause = 0.4;
  let clock = 0;
  let asked = 0;
  let awake = 0;
  const pointer = { x: -99, y: -99, i: 0, to: 0 };

  const FIRE_W = 22;
  const FIRE_H = 21;
  const fire = new Uint8Array(FIRE_W * FIRE_H);

  // ---- the room, drawn once per size
  function paintWall() {
    const g = wall.g;
    wall.c.width = W;
    wall.c.height = H;
    paintBricks(g, W, H, FLOOR);
    // scratched into the wall, only the pointer's light finds it
    const scratch = ["..x....x.x..", ".x....x...x.", "x....x.....x", ".x..x.....x.", "..x.x....x.."];
    if (W > 200) sprite(g, scratch, { x: "#a48a78" }, Math.round(W * 0.47), 26);
    // furnace: blocks around an arch, a hood into the dark
    const f = furnace;
    rect(g, "#4b4240", f + 9, 0, 22, 34);
    rect(g, "#5e5350", f + 9, 0, 3, 34);
    rect(g, "#3a3231", f + 27, 0, 4, 34);
    for (let j = 0; j < 9; j++) rect(g, "#554a47", f + 9 - j, 30 + j * 2, 22 + j * 2, 2);
    for (let row = 0; row < 8; row++)
      for (let i = 0; i < 4; i++) {
        const x = f + i * 11 - (row % 2) * 5;
        const from = Math.max(f, x);
        const to = Math.min(f + 40, x + 10);
        if (to > from) rect(g, ["#7b6d67", "#6c5f5a", "#857670", "#645853"][(row * 3 + i) % 4]!, from, 46 + row * 7, to - from, 6);
      }
    rect(g, "#8f817a", f - 1, 45, 42, 2);
    for (let y = 0; y < 26; y++) {
      const inset = y < 5 ? [7, 4, 3, 2, 1][y]! : 0;
      rect(g, "#120c0a", f + 8 + inset, 75 + y, 24 - inset * 2, 1);
    }

    // rack: a beam on two posts
    const { x, slots } = rack;
    const w = slots * 11 + 5;
    rect(g, "#6f4a2f", x, 47, w, 4);
    rect(g, "#8d6240", x, 47, w, 1);
    rect(g, "#5a3b26", x + 1, 51, 3, FLOOR - 51);
    rect(g, "#5a3b26", x + w - 4, 51, 3, FLOOR - 51);
    rect(g, "#7a5235", x + 1, 51, 1, FLOOR - 51);
    for (let i = 0; i < slots; i++) rect(g, "#b3aba3", x + 7 + i * 11, 51, 1, 2);

    // a block and an anvil at every station: the anvil of the mark, horn to the left
    for (const b of robots) {
      const a = b.home + 9;
      rect(g, "#5d3d28", a + 6, FLOOR - 6, 19, 8);
      rect(g, "#77502f", a + 6, FLOOR - 6, 19, 1);
      rect(g, "#432b1c", a + 22, FLOOR - 5, 3, 7);
      rect(g, "#6f6a66", a + 6, FLOOR - 3, 19, 1);
      const rows: [number, number, string][] = [[1, 27, "#fff6e8"], [0, 28, "#ddd4ca"], [1, 27, "#cbc2b8"], [4, 23, "#b7aea5"], [9, 15, "#9a918a"], [12, 9, "#8a817b"], [13, 7, "#8a817b"], [13, 7, "#8f867f"], [12, 9, "#9a918a"], [10, 13, "#aba29a"], [8, 17, "#c2b9b0"], [7, 19, "#a0978f"]];
      rows.forEach(([from, len, color], j) => rect(g, color, a + from, FLOOR - 18 + j, len, 1));
      // a lantern on a chain above it
      const l = b.home + 16;
      for (let y = 0; y < 50; y += 2) rect(g, "#6b5a4f", l, y, 1, 1);
      rect(g, "#8d7a5c", l - 2, 50, 5, 1);
      rect(g, "#3b2f26", l - 3, 51, 7, 7);
      rect(g, "#8d7a5c", l - 3, 58, 7, 1);
    }
  }

  function size() {
    const width = canvas.clientWidth || 1;
    scale = zoom ?? Math.min(8, Math.max(3, Math.round(width / 350)));
    const next = Math.ceil(width / scale);
    canvas.style.height = `${H * scale}px`;
    if (next === W) return;
    W = next;
    for (const c of [canvas, body.c, glow.c]) {
      c.width = W;
      c.height = H;
    }
    const wide = W > 230;
    furnace = wide ? Math.round(W * 0.055) + 6 : 5;
    rack = { slots: wide ? 5 : 2, x: 0 };
    rack.x = wide ? Math.round(W * 0.945) - (rack.slots * 11 + 5) - 4 : W - 31;
    const count = W > 330 ? 3 : wide ? 2 : 1;
    const from = furnace + 62;
    const step = (rack.x - 12 - from) / count;
    robots = Array.from({ length: count }, (_, i) => {
      const home = Math.round(wide ? from + step * i + step * 0.18 : furnace + 47);
      return { id: i, home, x: home, dir: 1, state: "idle", t: i * 0.5, hits: 0, need: 0, piece: 0, flash: 0 } satisfies Robot;
    });
    hung = [0, 1, 3].slice(0, rack.slots - 1).map((piece) => ({ piece, swing: 0 }));
    slips = [];
    paintWall();
  }

  // ---- what happens
  const go = (b: Robot, to: number, dt: number) => {
    const d = to - b.x;
    b.dir = d >= 0 ? 1 : -1;
    b.x += Math.sign(d) * Math.min(Math.abs(d), 30 * dt);
    return Math.abs(d) < 0.5;
  };

  function finish(b: Robot) {
    b.state = "deliver";
    b.t = 0;
  }

  function step(dt: number) {
    clock += dt;
    pause -= dt;
    // the smithy never stands still: when a robot is free, the next order falls in
    const free = robots.find((b) => b.state === "idle");
    if (free && pause <= 0) {
      free.state = "called";
      free.t = 0;
      slips.push({ x: free.home, y: -8, robot: free });
      pause = rand(1.6, 3.2);
    }
    pointer.i += (pointer.to - pointer.i) * Math.min(1, dt * 6);
    // now and then the cat looks up
    awake = awake > 0 ? awake - dt : Math.random() < dt / 14 ? 2.5 : 0;

    for (const s of slips) {
      s.y += 62 * dt;
      s.x += Math.sin(s.y * 0.13) * 9 * dt;
    }
    slips = slips.filter((s) => {
      if (s.y < FLOOR - 25) return true;
      s.robot.state = "fetch";
      return false;
    });

    for (const b of robots) {
      b.t += dt;
      b.flash = Math.max(0, b.flash - dt * 6);
      if (b.state === "fetch" && b.t > 0.7 && go(b, furnace + 45, dt)) {
        b.state = "carry";
        b.t = 0;
      } else if (b.state === "carry" && b.t > 0.35 && go(b, b.home, dt)) {
        Object.assign(b, { state: "work", t: 0, hits: 0, need: 7 + Math.floor(Math.random() * 5), dir: 1, piece: Math.floor(Math.random() * PIECES.length) });
      } else if (b.state === "work" && b.t > 0.6) {
        b.t -= 0.6;
        b.hits++;
        if (b.hits === Math.floor(b.need / 2) && ++asked % 2 === 1) {
          b.state = "ask";
          b.t = 0;
        } else if (b.hits >= b.need) finish(b);
      } else if (b.state === "ask" && b.t > 1.8) {
        b.state = "work";
        b.t = 0;
      } else if (b.state === "deliver" && go(b, rack.x - 4 + Math.min(hung.length, rack.slots - 1) * 11, dt)) {
        if (hung.length >= rack.slots) hung.shift();
        hung.push({ piece: b.piece, swing: 1 });
        b.state = "back";
        b.t = 0;
      } else if (b.state === "back" && b.t > 0.4 && go(b, b.home, dt)) {
        b.state = "idle";
        b.dir = 1;
        b.t = 0;
        pause = Math.min(pause, 0.6);
      }
      // the hammer lands
      if (b.state === "work" && b.t >= 0.42 && b.t - dt < 0.42) {
        b.flash = 1;
        for (let i = 0; i < 13; i++) sparks.push({ x: b.home + 20, y: FLOOR - 20, vx: rand(-46, 46), vy: rand(-74, -14), life: rand(0.25, 0.8) });
      }
    }
    for (const s of sparks) {
      s.vy += 190 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.y > FLOOR + 3) {
        s.y = FLOOR + 3;
        s.vy *= -0.35;
        s.vx *= 0.6;
      }
    }
    sparks = sparks.filter((s) => s.life > 0);
    for (const h of hung) h.swing = Math.max(0, h.swing - dt * 0.7);

    // the fire: heat rises from the lowest row, loses a little and drifts
    for (let x = 0; x < FIRE_W; x++) fire[(FIRE_H - 1) * FIRE_W + x] = Math.random() > 0.12 ? 15 : 9;
    for (let y = 0; y < FIRE_H - 1; y++)
      for (let x = 0; x < FIRE_W; x++) {
        const from = fire[(y + 1) * FIRE_W + Math.min(FIRE_W - 1, Math.max(0, x + Math.floor(Math.random() * 3) - 1))]!;
        const rim = Math.abs(x - FIRE_W / 2) > FIRE_W * 0.36 ? 1 : 0;
        fire[y * FIRE_W + x] = Math.max(0, from - (Math.random() < 0.62 ? 1 : 0) - rim);
      }
  }

  // ---- drawing
  function drawRobot(b: Robot, iron: (heat: number) => string) {
    const g = body.g;
    const moving = (b.state === "fetch" && b.t > 0.7) || b.state === "carry" || b.state === "deliver" || (b.state === "back" && b.t > 0.4);
    const pace = Math.floor(clock * 9) % 4;
    const x = Math.round(b.x);
    const bob = b.state === "idle" ? Math.floor(clock * 1.3 + b.id) % 2 : 0;
    // who walks, walks in front of the anvils
    const lane = moving || b.state === "carry" ? 4 : 0;
    const d = b.dir;
    const blink = b.state === "idle" && Math.floor(clock * 3 + b.id * 5) % 11 === 0;
    const eye = b.state === "ask" ? "#ffd166" : b.state === "idle" ? "#8fd6c0" : iron(0.5);
    const top = robotBody(body, glow, { x, y: FLOOR + 2 + lane, dir: d, pace: moving ? pace : null, bob, eye: blink ? null : eye });

    // arm, hammer, what it carries
    const arm = (ax: number, ay: number, w: number, h: number) => rect(g, "#b9b1a8", ax, ay, w, h);
    const hammer = (hx: number, hy: number, upright: boolean) => {
      if (upright) {
        rect(g, "#7d5232", hx, hy, 1, 7);
        rect(g, "#dcd3c9", hx - 3, hy - 3, 7, 4);
        rect(g, "#8d857e", hx - 3, hy, 7, 1);
      } else {
        rect(g, "#7d5232", hx, hy, 7, 1);
        rect(g, "#dcd3c9", hx + 6, hy - 3, 4, 7);
        rect(g, "#8d857e", hx + 6, hy + 3, 4, 1);
      }
    };
    if (b.state === "work") {
      if (b.t < 0.3) {
        arm(x + 3, top - 6, 2, 8);
        hammer(x + 4, top - 13, true);
      } else if (b.t < 0.4) {
        arm(x + 4, top - 2, 6, 2);
        hammer(x + 9, top - 8, true);
      } else {
        arm(x + 4, top + 1, 7, 2);
        hammer(x + 10, top + 1 - (b.t > 0.5 ? 1 : 0), false);
      }
    } else if (b.state === "ask") {
      arm(x + 3, top - 7 + (Math.floor(clock * 4) % 2), 2, 9);
      rect(g, "#dcd3c9", x + 2, top - 10 + (Math.floor(clock * 4) % 2), 4, 3);
    } else if (b.state === "carry") {
      arm(d > 0 ? x + 3 : x - 9, top + 2, 6, 2);
      rect(glow.g, iron(0.95), d > 0 ? x + 8 : x - 18, top + 1, 10, 2);
      rect(glow.g, iron(0.7), d > 0 ? x + 8 : x - 18, top + 3, 10, 1);
    } else if (b.state === "deliver") {
      arm(x + 3, top + 1, 6, 2);
      sprite(g, PIECES[b.piece]!, PIECE_COLORS, x + 7, top - 5);
    } else {
      arm(d > 0 ? x - 1 : x, top + 2, 2, 5);
    }

    // the iron on the anvil: long and white-hot at first, shorter and darker with every blow
    if (b.state === "work" || b.state === "ask") {
      const done = b.hits / b.need;
      const w = Math.round(12 - done * 4);
      rect(glow.g, iron(1 - done * 0.75 + b.flash * 0.3), b.home + 14 + Math.floor(done * 3), FLOOR - 20 - (done > 0.4 ? 1 : 0), w, done > 0.4 ? 3 : 2);
    }
  }

  function draw() {
    const accent = rgb(getComputedStyle(canvas).color);
    const back = rgb(getComputedStyle(canvas).backgroundColor);
    const { ramp, hot, white, warm, iron } = heat(accent);

    body.g.drawImage(wall.c, 0, 0);
    glow.g.clearRect(0, 0, W, H);

    for (let y = 0; y < FIRE_H; y++)
      for (let x = 0; x < FIRE_W; x++) {
        const v = fire[y * FIRE_W + x]!;
        if (v > 2) rect(glow.g, css(ramp(Math.floor(v / 2.2) / 7)), furnace + 9 + x, 79 + y, 1, 1);
      }
    rect(body.g, "#4a3f3b", furnace + 6, FLOOR - 3, 28, 3);

    for (const b of robots) {
      const on = Math.sin(clock * 7 + b.id * 2) > -0.9;
      rect(glow.g, css(on ? blend(hot, white, 0.35) : hot), b.home + 14, 52, 5, 5);
      rect(glow.g, css(blend(accent, hot, 0.5)), b.home + 14, 56, 5, 1);
      rect(body.g, "#3b2f26", b.home + 16, 52, 1, 5);
    }

    hung.forEach((h, i) => {
      const swing = Math.round(Math.sin(clock * 9) * h.swing * 2);
      sprite(body.g, PIECES[h.piece]!, PIECE_COLORS, rack.x + 5 + i * 11 + swing, 53);
    });
    if (W > 230) drawCat(body.g, furnace + 45, FLOOR + 9, awake > 0, clock);

    [...robots].sort((a, b) => Number(a.state !== "work") - Number(b.state !== "work")).forEach((b) => drawRobot(b, iron));
    for (const s of slips) {
      rect(body.g, "#f4ecdf", s.x - 3, s.y, 6, 7);
      rect(glow.g, "#8d8478", s.x - 3, s.y, 6, 7);
      rect(glow.g, "#4b443d", s.x - 2, s.y + 2, 4, 1);
      rect(glow.g, "#4b443d", s.x - 2, s.y + 4, 3, 1);
    }
    for (const s of sparks) rect(glow.g, iron(0.35 + s.life), s.x, s.y, 1, 1);

    // ---- light
    const flicker = 0.92 + Math.sin(clock * 11) * 0.04 + Math.sin(clock * 17.3) * 0.04;
    const lights: Light[] = [{ x: furnace + 20, y: 90, r: 118, i: 1.5 * flicker, c: warm }];
    for (const b of robots) {
      lights.push({ x: b.home + 16, y: 58, r: 78, i: 1, c: [255, 214, 160] });
      if (b.state === "work" || b.state === "ask") lights.push({ x: b.home + 20, y: FLOOR - 21, r: 58 + b.flash * 26, i: 0.95 - (b.hits / b.need) * 0.35 + b.flash * 0.9, c: warm });
      if (b.state === "carry") lights.push({ x: b.x + b.dir * 12, y: FLOOR - 9, r: 52, i: 1, c: warm });
      if (b.state === "idle" || b.state === "called" || b.state === "fetch" || b.state === "back" || b.state === "deliver") lights.push({ x: b.x, y: FLOOR - 16, r: 34, i: 0.42, c: [200, 214, 214] });
    }
    lights.push({ x: rack.x + rack.slots * 5.5, y: 60, r: 78, i: 1.35, c: [255, 224, 184] });
    if (pointer.i > 0.02) lights.push({ x: pointer.x, y: pointer.y, r: 50, i: pointer.i, c: [255, 226, 186] });

    // the room is lost in the dark at the top and at the lower edge
    lightUp(screen, body, glow, lights, back, (y) => Math.min(1, y / 44) ** 1.6 * Math.min(1, (H - y) / 9));
  }

  size();
  for (let i = 0; i < 50; i++) step(1 / FPS);
  if (still) {
    // one good moment: everybody at work
    robots.forEach((b, i) => Object.assign(b, { state: "work", x: b.home, t: i % 2 ? 0.1 : 0.45, hits: 2 + i, need: 9, flash: i % 2 ? 0 : 1 }));
    slips = [];
  }
  draw();

  return play(canvas, { size, step, draw, scale: () => scale, pointer }, still);
}
