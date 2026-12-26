import { rect, seeded, sprite } from "@scenes/pixel-stage";

/** The furniture of the page pictures (page-scenes.ts). Everything stands on `f`, the floor, with `x` its left edge. */
type G = CanvasRenderingContext2D;

export function disc(g: G, color: string, x: number, y: number, r: number) {
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.round(Math.sqrt(r * r + r * 0.6 - dy * dy));
    rect(g, color, x - half, y + dy, half * 2 + 1, 1);
  }
}

// ---- walls and floors

function slabs(g: G, W: number, H: number, f: number) {
  rect(g, "#4a3d36", 0, f, W, H - f);
  rect(g, "#6d5a4e", 0, f, W, 1);
  const r = seeded(5);
  for (let x = 0; x < W; x += 13 + Math.floor(r() * 17)) rect(g, "#352a25", x, f + 1, 1, H - f);
}

function boardsFloor(g: G, W: number, H: number, f: number) {
  rect(g, "#5a3f2c", 0, f, W, H - f);
  rect(g, "#80593b", 0, f, W, 1);
  const r = seeded(9);
  for (let y = f + 3; y < H; y += 3) {
    rect(g, "#412c1e", 0, y, W, 1);
    for (let x = Math.floor(r() * 30); x < W; x += 24 + Math.floor(r() * 26)) rect(g, "#412c1e", x, y - 2, 1, 2);
  }
}

/** Upright boards with posts and a brace here and there: the store. */
export function plankWall(g: G, W: number, H: number, f: number) {
  const r = seeded(31);
  for (let x = 0; x < W; ) {
    const w = 5 + Math.floor(r() * 4);
    const v = r();
    rect(g, v > 0.7 ? "#5f4633" : v > 0.3 ? "#543d2d" : "#493528", x, 0, w, f);
    rect(g, "#33241b", x + w - 1, 0, 1, f);
    if (r() > 0.6) rect(g, "#3b2a20", x + 2, Math.floor(r() * f), 1, 3);
    x += w;
  }
  slabs(g, W, H, f);
}

/** Plaster above a panel of dark wood: the office. */
export function plasterWall(g: G, W: number, H: number, f: number) {
  const r = seeded(17);
  rect(g, "#4d5552", 0, 0, W, f);
  for (let i = 0; i < W; i++) rect(g, r() > 0.5 ? "#566059" : "#454d4b", r() * W, r() * (f - 14), 2 + Math.floor(r() * 4), 1);
  rect(g, "#8a5f3d", 0, f - 13, W, 1);
  rect(g, "#553a27", 0, f - 12, W, 12);
  for (let x = 4; x < W; x += 17) {
    rect(g, "#6b4a32", x, f - 10, 13, 8);
    rect(g, "#46301f", x + 1, f - 9, 11, 6);
  }
  boardsFloor(g, W, H, f);
}

/** Blocks of cold stone of every size: the tower with the clockwork. */
export function stoneWall(g: G, W: number, H: number, f: number) {
  const r = seeded(43);
  rect(g, "#26242a", 0, 0, W, f);
  for (let y = 0; y < f; ) {
    const h = 7 + Math.floor(r() * 4);
    for (let x = -Math.floor(r() * 20); x < W; ) {
      const w = 13 + Math.floor(r() * 18);
      const v = r();
      rect(g, v > 0.75 ? "#5c5660" : v > 0.3 ? "#4e4952" : "#433f48", x + 1, y + 1, w - 1, h - 1);
      if (v > 0.5) rect(g, "#6b6570", x + 2, y + 1, Math.max(1, w - 6), 1);
      x += w;
    }
    y += h;
  }
  slabs(g, W, H, f);
}

// ---- lamps, each of its own kind

export function cordLamp(g: G, x: number, y: number) {
  rect(g, "#4b3d35", x, 0, 1, y);
  rect(g, "#8d7a5c", x - 1, y, 3, 1);
  rect(g, "#7a4a2c", x - 3, y + 1, 7, 1);
  rect(g, "#99603a", x - 4, y + 2, 9, 2);
}
export function lantern(g: G, x: number, y: number) {
  rect(g, "#8d7a5c", x - 4, y - 3, 5, 1);
  rect(g, "#8d7a5c", x, y - 3, 1, 2);
  rect(g, "#6b5a4f", x - 2, y - 1, 5, 1);
  rect(g, "#3b2f26", x - 2, y, 5, 5);
  rect(g, "#6b5a4f", x - 2, y + 5, 5, 1);
}

// ---- furniture

export function table(g: G, x: number, f: number, w: number, h = 13) {
  rect(g, "#99704a", x, f - h, w, 1);
  rect(g, "#7a5235", x, f - h + 1, w, 2);
  rect(g, "#563822", x + 2, f - h + 3, 3, h - 1);
  rect(g, "#563822", x + w - 5, f - h + 3, 3, h - 1);
  rect(g, "#4a2f1e", x + 5, f - 4, w - 10, 1);
}

export function bench(g: G, x: number, f: number) {
  table(g, x, f, 52);
  // drawer, vice, a box of nails
  rect(g, "#6b4427", x + 8, f - 10, 14, 5);
  rect(g, "#d9a441", x + 14, f - 8, 2, 1);
  sprite(g, ["ss..ss", "ssllss", ".dddd.", "..dd.."], { s: "#8b847d", l: "#d2cac0", d: "#5f5953" }, x + 41, f - 17);
  rect(g, "#7a5235", x + 27, f - 16, 9, 3);
  for (const i of [28, 30, 33]) rect(g, "#cfc7be", x + i, f - 17, 1, 1);
  // the plan of an anvil
  rect(g, "#3d5f7d", x + 2, 13, 21, 14);
  rect(g, "#527a9c", x + 2, 13, 21, 1);
  sprite(g, ["xxxxxxxxxxx", ".xxxxxxxxxx", "....xxxx...", "....xxxx...", "..xxxxxxxx."], { x: "#b9d3e6" }, x + 7, 17);
}

export function grindstone(g: G, x: number, f: number) {
  rect(g, "#6b4427", x + 2, f - 9, 3, 9);
  rect(g, "#6b4427", x + 22, f - 9, 3, 9);
  rect(g, "#8a5a36", x, f - 10, 27, 2);
  rect(g, "#7a5235", x + 7, f - 3, 14, 3);
  rect(g, "#5a86a0", x + 8, f - 3, 12, 1);
}

export function door(g: G, x: number, f: number) {
  for (let i = 0; i < 28; i++) {
    const top = Math.round(12 + Math.abs(i - 13.5) ** 2 / 19);
    rect(g, "#8a7466", x + i, top - 3, 1, f - top + 3);
    if (i > 2 && i < 25) rect(g, i % 6 === 2 ? "#3b2619" : "#6f4a2f", x + i, top, 1, f - top);
  }
  for (const y of [20, 36]) rect(g, "#4b4240", x + 3, y, 14, 2);
  rect(g, "#d9a441", x + 21, 30, 2, 3);
  lantern(g, x + 35, 20);
}

/** A tub of water with blades in it, below a board with bars of metal. */
export function quench(g: G, x: number, f: number) {
  rect(g, "#6b4427", x + 3, f - 12, 18, 12);
  rect(g, "#8a5a36", x + 5, f - 12, 11, 12);
  rect(g, "#8d7a5c", x + 3, f - 10, 18, 1);
  rect(g, "#8d7a5c", x + 3, f - 3, 18, 1);
  for (const [i, h] of [[6, 9], [11, 12], [16, 7]] as const) {
    rect(g, "#7d5232", x + i, f - 12 - h, 1, 4);
    rect(g, "#d9a441", x + i - 1, f - 12 - h + 4, 3, 1);
    rect(g, "#cfc7be", x + i, f - 12 - h + 5, 1, h - 5);
  }
  rect(g, "#7a5235", x, 17, 25, 2);
  for (const [i, w, c] of [[2, 6, "#b3aba3"], [9, 6, "#d9a441"], [17, 6, "#b3632c"]] as const) rect(g, c, x + i, 14, w, 3);
  rect(g, "#d9a441", x + 11, 11, 4, 3);
}

export function stairs(g: G, x: number, f: number, w = 46) {
  for (let i = 0; i * 5 < w; i++) {
    const top = f - 4 - (Math.floor(w / 5) - i) * 4;
    rect(g, "#4a2f1e", x + i * 5, top, 5, f - top);
    rect(g, "#99704a", x + i * 5, top, 6, 1);
    rect(g, "#7a5235", x + i * 5 + 2, top - 9, 1, 9);
  }
  for (let i = 0; i < w; i++) rect(g, "#99704a", x + i, f - 14 - Math.floor(w / 5) * 4 + Math.floor(i * 0.8), 1, 2);
}

export const CRATES: ReadonlyArray<readonly [string, string]> = [["#b3632c", "#dd8a4c"], ["#3f6f8f", "#6699ba"], ["#4f7d5a", "#79a883"], ["#7a5a94", "#a383bd"], ["#a88636", "#d1b05c"], ["#9a4640", "#c46f68"]];
/** What lies in the rack: crates in the colours of projects, and among them a chest, a keg and rolls of paper. */
export const GOODS = CRATES.length + 3;

export function goods(g: G, x: number, y: number, kind: number) {
  if (kind === CRATES.length) {
    rect(g, "#5a3b26", x, y + 2, 11, 7);
    rect(g, "#7d5232", x + 1, y + 1, 9, 3);
    rect(g, "#d9a441", x, y + 4, 11, 1);
    rect(g, "#d9a441", x + 5, y + 4, 1, 3);
  } else if (kind === CRATES.length + 1) {
    rect(g, "#6b4427", x + 2, y + 1, 7, 8);
    rect(g, "#8a5a36", x + 3, y + 1, 4, 8);
    for (const dy of [2, 6]) rect(g, "#a0918a", x + 2, y + dy, 7, 1);
  } else if (kind === CRATES.length + 2) {
    for (const [dx, dy] of [[0, 6], [4, 6], [8, 6], [2, 3], [6, 3]] as const) {
      rect(g, "#c9b48e", x + dx, y + dy, 3, 3);
      rect(g, "#7d6a48", x + dx + 1, y + dy + 1, 1, 1);
    }
  } else crate(g, x, y, 11, 9, kind);
}

export function crate(g: G, x: number, y: number, w: number, h: number, kind: number) {
  const [dark, light] = CRATES[kind % CRATES.length]!;
  rect(g, dark, x, y, w, h);
  rect(g, light, x, y, w, 1);
  rect(g, light, x, y + 1, 1, h - 1);
  rect(g, "#1d1512", x + 2, y + h - 1, w - 4, 1);
  if (h > 11) {
    for (let i = 0; i < h - 4; i++) rect(g, light, x + 2 + Math.round((i / (h - 5)) * (w - 5)), y + 2 + i, 1, 1);
    return;
  }
  rect(g, "#efe4cc", x + Math.floor(w / 2) - 1, y + 3, 4, 3);
}

export function cabinet(g: G, x: number, f: number) {
  rect(g, "#563822", x, f - 21, 36, 21);
  rect(g, "#99704a", x - 1, f - 22, 38, 2);
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 4; i++) {
      // one drawer stands open, papers in it
      const open = row === 1 && i === 2;
      rect(g, open ? "#8a5f3d" : "#75502f", x + 1 + i * 9, f - 19 + row * 6 + (open ? 1 : 0), 8, 5);
      rect(g, "#d9a441", x + 4 + i * 9, f - 17 + row * 6 + (open ? 1 : 0), 2, 1);
      if (open) rect(g, "#efe4cc", x + 2 + i * 9, f - 19 + row * 6, 6, 1);
    }
  // an ink pot and a pile of lists on top
  rect(g, "#3f5670", x + 5, f - 25, 4, 3);
  rect(g, "#efe4cc", x + 21, f - 24, 11, 1);
  rect(g, "#c9b48e", x + 22, f - 23, 9, 1);
}

export function chart(g: G, x: number) {
  rect(g, "#7a5235", x, 6, 38, 1);
  rect(g, "#d3c19a", x + 1, 7, 36, 15);
  rect(g, "#b5a27a", x + 1, 21, 36, 1);
  sprite(g, ["....ggg.........gggg....", "..ggggggg.....gggggggg..", "..gggggg.....ggggggggg..", "....ggg.......ggggggg...", ".....gg........gggg.....", ".....ggg........gg..gg..", "......g.........g...gg.."], { g: "#8f9a62" }, x + 7, 10);
}

export function scales(g: G, x: number, f: number) {
  table(g, x, f, 40);
  rect(g, "#d9a441", x + 13, f - 15, 9, 2);
  rect(g, "#d9a441", x + 17, f - 26, 1, 11);
  rect(g, "#efe4cc", x + 29, f - 15, 7, 2);
  rect(g, "#c9b48e", x + 30, f - 17, 7, 2);
}

export function cart(g: G, x: number, f: number) {
  rect(g, "#c2452d", x + 3, f - 5, 26, 2);
  rect(g, "#c2452d", x + 2, f - 20, 2, 16);
  rect(g, "#8a817b", x - 1, f - 20, 4, 2);
  for (const i of [8, 24]) {
    disc(g, "#2c2522", x + i, f - 1, 2);
    rect(g, "#a0918a", x + i, f - 1, 1, 1);
  }
  crate(g, x + 6, f - 17, 15, 12, 4);
  rect(g, "#a8926c", x + 22, f - 10, 7, 5);
  rect(g, "#c9b48e", x + 23, f - 11, 4, 2);
}

export function bookcase(g: G, x: number, f: number) {
  const COLORS = ["#8c3f33", "#a9643b", "#4f6b5c", "#3f5670", "#b08d4c", "#6d5a7a", "#c9b48e"];
  rect(g, "#3a261a", x, 9, 36, f - 9);
  rect(g, "#99704a", x - 1, 8, 38, 2);
  rect(g, "#6f4a2f", x, 10, 2, f - 10);
  rect(g, "#563822", x + 34, 10, 2, f - 10);
  const r = seeded(71);
  for (const y of [20, 32, f - 2]) {
    let bx = x + 3;
    const stop = x + (y === 32 ? 20 : 32);
    while (bx < stop) {
      const h = 6 + Math.floor(r() * 4);
      rect(g, COLORS[Math.floor(r() * COLORS.length)]!, bx, y - h, r() > 0.6 ? 3 : 2, h);
      bx += r() > 0.8 ? 4 : 3;
    }
    rect(g, "#8a5f3d", x + 2, y, 32, 2);
  }
  // a jar and a small ship between the books
  rect(g, "#6699ba", x + 23, 27, 5, 5);
  rect(g, "#c4d8e4", x + 23, 27, 1, 5);
  rect(g, "#8d7a5c", x + 24, 26, 3, 1);
}

export function plant(g: G, x: number, f: number) {
  rect(g, "#9a5a3a", x + 3, f - 7, 9, 7);
  rect(g, "#b8714c", x + 2, f - 8, 11, 2);
  sprite(g, ["...g...l...g...", ".g..g..l..g..g.", "g.l..g.l.g..l.g", "..gl..glg..lg..", "g...l.glg.l...g", ".gl..lglgl..lg.", "...gl.glg.lg...", ".....lglgl.....", "......lgl......", ".......g......."], { g: "#4f7d5a", l: "#79a883" }, x, f - 18);
}

export function armchair(g: G, x: number, f: number) {
  rect(g, "#7a3a34", x + 2, f - 19, 20, 15);
  rect(g, "#9a4c44", x + 3, f - 20, 18, 2);
  rect(g, "#8a433b", x, f - 11, 5, 9);
  rect(g, "#8a433b", x + 19, f - 11, 5, 9);
  rect(g, "#a85a50", x, f - 12, 5, 2);
  rect(g, "#a85a50", x + 19, f - 12, 5, 2);
  rect(g, "#a85a50", x + 5, f - 8, 14, 2);
  for (const i of [2, 20]) rect(g, "#3a261a", x + i, f - 2, 2, 2);
}

export function coffee(g: G, x: number, f: number) {
  rect(g, "#563822", x, f - 12, 22, 12);
  rect(g, "#99704a", x - 1, f - 13, 24, 2);
  rect(g, "#75502f", x + 2, f - 9, 8, 8);
  rect(g, "#75502f", x + 12, f - 9, 8, 8);
  // brass machine and cups
  rect(g, "#a57f3a", x + 3, f - 25, 11, 12);
  rect(g, "#d9b35f", x + 3, f - 25, 11, 1);
  rect(g, "#d9b35f", x + 6, f - 28, 5, 3);
  rect(g, "#2c2522", x + 5, f - 18, 7, 4);
  rect(g, "#efe4cc", x + 7, f - 16, 3, 2);
  rect(g, "#9a4640", x + 17, f - 16, 3, 3);
}

export function rolls(g: G, x: number, f: number) {
  rect(g, "#3a261a", x, 13, 34, f - 13);
  rect(g, "#99704a", x - 1, 12, 36, 2);
  // pigeonholes, some of them empty, one with a ribbon
  const r = seeded(12);
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 4; i++) {
      const [cx, cy] = [x + 2 + i * 8, 16 + row * 7];
      rect(g, "#1f1510", cx, cy, 6, 5);
      const n = Math.floor(r() * 4);
      for (let k = 0; k < n; k++) {
        rect(g, k === 2 ? "#e2cfa0" : "#c9b48e", cx + (k === 2 ? 1 : k * 3), cy + (k === 2 ? 0 : 2), 3, 3);
        rect(g, "#7d6a48", cx + (k === 2 ? 2 : k * 3 + 1), cy + (k === 2 ? 1 : 3), 1, 1);
      }
    }
  rect(g, "#c2452d", x + 11, 27, 2, 4);
}

const DIGITS = ["xxxx.xx.xx.xxxx", ".x.xx..x..x.xxx", "xxx..xxxxx..xxx", "xxx..xxxx..xxxx", "x.xx.xxxx..x..x", "xxxx..xxx..xxxx", "xxxx..xxxx.xxxx", "xxx..x..x.x..x.", "xxxx.xxxxx.xxxx", "xxxx.xxxx..xxxx"];
/** A leaf of the calendar with the day of the month. */
export function calendar(g: G, x: number, y: number, day: number) {
  rect(g, "#c2452d", x, y, 19, 4);
  for (const i of [4, 14]) rect(g, "#cfc7be", x + i, y - 1, 1, 3);
  rect(g, "#efe6d2", x, y + 4, 19, 13);
  rect(g, "#c2b69e", x, y + 16, 19, 1);
  const text = String(day);
  const at = x + (text.length > 1 ? 3 : 7);
  [...text].forEach((d, i) => [...DIGITS[Number(d)]!].forEach((c, k) => c === "x" && rect(g, "#3b2f2a", at + i * 7 + (k % 3) * 2, y + 5 + Math.floor(k / 3) * 2, 2, 2)));
}

export function dial(g: G, x: number, y: number, r: number, time: Date) {
  disc(g, "#a57f3a", x, y, r);
  disc(g, "#e9dfcc", x, y, r - 1);
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) rect(g, "#6b4427", x + dx * (r - 2), y + dy * (r - 2), 1, 1);
  const hand = (turn: number, len: number, color: string) => {
    for (let i = 0; i <= len; i++) rect(g, color, x + Math.sin(turn * Math.PI * 2) * i, y - Math.cos(turn * Math.PI * 2) * i, 1, 1);
  };
  hand(((time.getHours() % 12) + time.getMinutes() / 60) / 12, r - 4, "#3b2f2a");
  hand(time.getMinutes() / 60, r - 2, "#8c2f1e");
}

export function telescope(g: G, x: number, f: number) {
  for (let i = 0; i < 16; i++) {
    rect(g, "#6b4427", x + 14 - Math.round(i / 2), f - 16 + i, 1, 1);
    rect(g, "#8a5a36", x + 14 + Math.round(i / 2), f - 16 + i, 1, 1);
  }
  for (let i = 0; i < 24; i++) {
    const thick = i > 15 ? 5 : i > 6 ? 4 : 2;
    rect(g, i === 15 || i === 6 ? "#e8c777" : "#a57f3a", x + 3 + i, f - 13 - Math.round(i * 0.55) - Math.floor(thick / 2), 1, thick);
  }
}

