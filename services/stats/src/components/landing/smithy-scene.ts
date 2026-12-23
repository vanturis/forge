/**
 * The smithy of the start page: a pixel drawing that lives. An order falls in as a slip of paper, a robot fetches
 * iron from the furnace, hammers it on an anvil shaped like the FORGE mark, sometimes raises its hand to ask, and
 * hangs the piece on the rack: that is a commit. Everything is drawn here, in whole pixels of a small picture
 * that is scaled up. It is lit pixel by pixel: the wall shows only where fire, hot iron or the pointer lights it.
 */

/** Height of the picture in its own pixels, and where the floor begins. */
const H = 116;
const FLOOR = 101;
const FPS = 24;

type RGB = readonly [number, number, number];

interface Light {
  x: number;
  y: number;
  r: number;
  i: number;
  c: RGB;
}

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

/** Finished pieces, hanging: s steel, l light edge, d dark, w wood, g brass. */
const PIECES = [
  ["..g..", ".ggg.", "..w..", "ggggg", ".lsd.", ".lsd.", ".lsd.", ".lsd.", ".lsd.", ".lsd.", ".lsd.", "..s.."],
  [".lss.", "l..sd", "l..sd", "l..sd", ".lsd.", "..s..", "..s..", "..s..", "..sss", "..s..", "..sss", "....."],
  ["lssd.", "lssdd", "lssd.", "..w..", "..w..", "..w..", "..w..", "..w..", "..w..", "..w.."],
  ["..l..", "l.s.d", ".lsd.", "ls.sd", ".lsd.", "l.s.d", "..d.."],
  ["ls.sd", "l...d", "l...d", "l...d", "ls.sd", ".lsd."],
] as const;
const PIECE_COLORS: Record<string, string> = { s: "#b3aba3", l: "#efe7dc", d: "#756d67", w: "#7d5232", g: "#d9a441" };

/** The cat by the furnace, asleep and looking up. */
const CAT_ASLEEP = ["..o..o...........", "..oooo...ooooo...", ".oooooo.ootootoo.", ".oeooeoootootooo.", ".oowwooooooooooot", "..ooooooooooootTt"];
const CAT_AWAKE = ["..o..o...........", "..oooo...........", ".oooooo..........", ".oeooeo..ooooo...", ".oowwooootootoo.t", "..oooooootootooot", "..ooooooooooooot.", "..oo.oo...oo.oo.."];

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function rgb(css: string): RGB {
  const n = css.match(/[\d.]+/g)?.map(Number) ?? [249, 115, 22];
  const k = css.startsWith("color(") ? 255 : 1;
  return [n[0]! * k, n[1]! * k, n[2]! * k];
}
const blend = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const css = (c: RGB) => `rgb(${c.map(Math.round).join(" ")})`;

export function smithy(canvas: HTMLCanvasElement, still: boolean): () => void {
  const screen = canvas.getContext("2d")!;
  const layer = () => {
    const c = document.createElement("canvas");
    return { c, g: c.getContext("2d", { willReadFrequently: true })! };
  };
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

  const rect = (g: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const sprite = (g: CanvasRenderingContext2D, rows: readonly string[], colors: Record<string, string>, x: number, y: number) =>
    rows.forEach((row, j) => [...row].forEach((ch, i) => colors[ch] && rect(g, colors[ch], x + i, y + j, 1, 1)));

  // ---- the room, drawn once per size
  function paintWall() {
    const g = wall.g;
    wall.c.width = W;
    wall.c.height = H;
    let seed = 7;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    rect(g, "#2a211d", 0, 0, W, H);
    for (let row = 0; row * 7 < FLOOR; row++) {
      for (let x = -(row % 2) * 8; x < W; x += 16) {
        const v = r();
        const color = v > 0.86 ? "#6b5346" : v > 0.5 ? "#5b463b" : v > 0.18 ? "#523f35" : "#453530";
        rect(g, color, x + 1, row * 7 + 1, 15, 6);
        if (r() > 0.6) rect(g, "#6f574a", x + 2 + Math.floor(r() * 9), row * 7 + 1, 3, 1);
        if (r() > 0.8) rect(g, "#3b2d27", x + 3 + Math.floor(r() * 9), row * 7 + 4, 2, 1);
      }
    }
    // scratched into the wall, only the pointer's light finds it
    const scratch = ["..x....x.x..", ".x....x...x.", "x....x.....x", ".x..x.....x.", "..x.x....x.."];
    if (W > 200) sprite(g, scratch, { x: "#a48a78" }, Math.round(W * 0.47), 26);
    // floor: stone slabs
    rect(g, "#4a3d36", 0, FLOOR, W, H - FLOOR);
    rect(g, "#6d5a4e", 0, FLOOR, W, 1);
    for (let x = 0; x < W; x += 22) {
      rect(g, "#352a25", x + 9, FLOOR + 1, 1, 6);
      rect(g, "#352a25", x, FLOOR + 7, 1, 8);
    }
    rect(g, "#352a25", 0, FLOOR + 7, W, 1);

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
    scale = Math.min(8, Math.max(3, Math.round(width / 350)));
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
    const bob = moving ? pace % 2 : b.state === "idle" ? Math.floor(clock * 1.3 + b.id) % 2 : 0;
    // who walks, walks in front of the anvils
    const lane = moving || b.state === "carry" ? 4 : 0;
    const y = FLOOR + 2 + lane - (moving && pace % 2 ? 1 : 0);
    const d = b.dir;
    // legs
    const [near, far] = moving ? ([[2, 0], [0, 1], [-2, 0], [0, -1]] as const)[pace]! : [0, 0];
    rect(g, "#6b645e", x - 3 + near, y - 4, 2, 4);
    rect(g, "#857d76", x + 1 - near, y - 4 + (far > 0 ? -1 : 0), 2, 4);
    const top = y - 12 + (b.state === "idle" ? bob : 0);
    // a dark outline keeps two of them apart when they pass each other
    rect(g, "#120c0a", x - 6, top - 9, 12, 10);
    rect(g, "#120c0a", x - 5, top, 10, 9);
    // torso with a leather apron
    rect(g, "#a59d95", x - 4, top, 8, 8);
    rect(g, "#8a5a36", x - 3, top + 2, 7, 6);
    rect(g, "#a87247", x - 3, top + 2, 7, 1);
    rect(g, "#6b4427", x - 4, top + 5, 8, 1);
    // head: a box with a visor that shows how the robot is doing
    const head = top - 8;
    rect(g, "#cfc7be", x - 5, head, 10, 8);
    rect(g, "#f1e9df", x - 5, head, 10, 1);
    rect(g, "#968e87", x - 5, head + 7, 10, 1);
    rect(g, "#968e87", d > 0 ? x - 5 : x + 4, head + 1, 1, 6);
    rect(g, "#d9a441", x - 6 + (d > 0 ? 0 : 11), head + 3, 1, 2);
    rect(g, "#17110f", x - 4 + d, head + 2, 8, 4);
    const blink = b.state === "idle" && Math.floor(clock * 3 + b.id * 5) % 11 === 0;
    const eye = b.state === "ask" ? "#ffd166" : b.state === "idle" ? "#8fd6c0" : iron(0.5);
    if (!blink) {
      rect(glow.g, eye, x - 2 + d * 2, head + 3, 1, 2);
      rect(glow.g, eye, x + 1 + d * 2, head + 3, 1, 2);
    }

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
    const deep = blend(accent, [70, 8, 4], 0.72);
    const hot = blend(accent, [255, 208, 110], 0.62);
    const white: RGB = [255, 247, 222];
    const ramp = (h: number): RGB => (h < 0.35 ? blend(deep, accent, h / 0.35) : h < 0.7 ? blend(accent, hot, (h - 0.35) / 0.35) : blend(hot, white, Math.min(1, (h - 0.7) / 0.3)));
    // iron cools in five steps, not evenly: that is what makes it look drawn
    const iron = (heat: number) => css(ramp(Math.round(Math.min(1, Math.max(0, heat)) * 5) / 5));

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
    const breath = Math.floor(clock * 0.8) % 2;
    if (W > 230) {
      const cat = awake ? CAT_AWAKE : CAT_ASLEEP;
      const [cx, cy] = [furnace + 45, FLOOR + 9 - cat.length];
      const outline = Object.fromEntries([..."otTew"].map((k) => [k, "#120c0a"]));
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1]] as const) sprite(body.g, cat, outline, cx + dx, cy + dy);
      sprite(body.g, cat, { o: "#c9ae92", t: "#7a6250", T: "#7a6250", e: awake ? "#17110f" : "#7a6250", w: "#fff4e4" }, cx, cy);
      // it breathes: the back rises by a pixel
      if (!awake && breath) rect(body.g, "#c9ae92", cx + 9, cy, 5, 1);
    }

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
    const warm = blend(accent, [255, 214, 150], 0.5);
    const lights: Light[] = [{ x: furnace + 20, y: 90, r: 118, i: 1.5 * flicker, c: warm }];
    for (const b of robots) {
      lights.push({ x: b.home + 16, y: 58, r: 78, i: 1, c: [255, 214, 160] });
      if (b.state === "work" || b.state === "ask") lights.push({ x: b.home + 20, y: FLOOR - 21, r: 58 + b.flash * 26, i: 0.95 - (b.hits / b.need) * 0.35 + b.flash * 0.9, c: warm });
      if (b.state === "carry") lights.push({ x: b.x + b.dir * 12, y: FLOOR - 9, r: 52, i: 1, c: warm });
      if (b.state === "idle" || b.state === "called" || b.state === "fetch" || b.state === "back" || b.state === "deliver") lights.push({ x: b.x, y: FLOOR - 16, r: 34, i: 0.42, c: [200, 214, 214] });
    }
    lights.push({ x: rack.x + rack.slots * 5.5, y: 60, r: 78, i: 1.35, c: [255, 224, 184] });
    if (pointer.i > 0.02) lights.push({ x: pointer.x, y: pointer.y, r: 50, i: pointer.i, c: [255, 226, 186] });

    const lit = body.g.getImageData(0, 0, W, H);
    const own = glow.g.getImageData(0, 0, W, H).data;
    const p = lit.data;
    for (let y = 0; y < H; y++) {
      // the room is lost in the dark at the top and at the lower edge
      const edge = Math.min(1, y / 44) ** 1.6 * Math.min(1, (H - y) / 9);
      for (let x = 0; x < W; x++) {
        const o = (y * W + x) * 4;
        if (own[o + 3]! > 0) {
          p[o] = own[o]!;
          p[o + 1] = own[o + 1]!;
          p[o + 2] = own[o + 2]!;
          continue;
        }
        let r = 0.05;
        let g = 0.05;
        let b = 0.055;
        for (const l of lights) {
          const dx = x - l.x;
          const dy = (y - l.y) * 1.15;
          const d = dx * dx + dy * dy;
          if (d > l.r * l.r) continue;
          const k = (1 - Math.sqrt(d) / l.r) ** 1.7 * l.i;
          r += (k * l.c[0]) / 255;
          g += (k * l.c[1]) / 255;
          b += (k * l.c[2]) / 255;
        }
        // few steps with a dither between them, like shading by hand
        const t = BAYER[(y & 3) * 4 + (x & 3)]!;
        // stepped as one brightness: stepping the three colours apart would tint the shadows green and red
        const top = Math.max(r, g, b);
        const q = Math.min(1.25, Math.floor(top * edge * 6 + t) / 6) / top;
        p[o] = Math.min(255, back[0] + p[o]! * r * q);
        p[o + 1] = Math.min(255, back[1] + p[o + 1]! * g * q);
        p[o + 2] = Math.min(255, back[2] + p[o + 2]! * b * q);
      }
    }
    screen.putImageData(lit, 0, 0);
  }

  size();
  for (let i = 0; i < 50; i++) step(1 / FPS);
  if (still) {
    // one good moment: everybody at work
    robots.forEach((b, i) => Object.assign(b, { state: "work", x: b.home, t: i % 2 ? 0.1 : 0.45, hits: 2 + i, need: 9, flash: i % 2 ? 0 : 1 }));
    slips = [];
  }
  draw();

  let frame = 0;
  let last = 0;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const dt = (now - last) / 1000;
    if (dt < 1 / FPS) return;
    last = now;
    step(Math.min(0.1, dt));
    draw();
  };
  const place = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return { x: (e.clientX - box.left) / scale, y: (e.clientY - box.top) / scale };
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    const at = place(e);
    pointer.x = at.x;
    pointer.y = at.y;
    pointer.to = at.y > -14 && at.y < H + 6 ? 0.85 : 0;
  };
  const io = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry?.isIntersecting && !still) {
      last = performance.now();
      frame = requestAnimationFrame(loop);
    }
  });
  io.observe(canvas);
  const resize = () => {
    size();
    if (still) draw();
  };
  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", move, { passive: true });

  return () => {
    cancelAnimationFrame(frame);
    io.disconnect();
    window.removeEventListener("resize", resize);
    window.removeEventListener("pointermove", move);
  };
}
