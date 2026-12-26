import { blend, css, drawCat, heat, inks, layer, lightUp, rand, rect, robotBody, type Light, type RGB } from "@scenes/pixel-stage";
import { picture, type Picture } from "./picture";

/** Height in pixels of the picture: a robot and the iron it stands on. */
const H = 28;
const BAR = 5;
const GROUND = H - BAR;
const CAT = 18;
const CALM = "#8fd6c0";
/** seconds from one blow of the hammer to the next, and how long it is up */
const BEAT = 0.75;
const LIFTED = 0.5;
const COLD: RGB = [44, 44, 47];

export interface UsageState {
  /** share that is used, 0 to 100 */
  value: number;
  /** a session of this provider works right now */
  working: boolean;
}

/**
 * The meter of the usage card: a bar of iron that glows as far as the plan is used, hottest at its end. While a
 * session works the robot forges right there; otherwise it strolls along the bar, and the cat sleeps where there
 * is room. Nothing is painted behind them, so the card shows through.
 */
export function usageScene(canvas: HTMLCanvasElement, zoom: number, state: () => UsageState): Picture {
  const screen = canvas.getContext("2d")!;
  const body = layer();
  const glow = layer();
  const pointer = { x: -99, y: -99, i: 0, to: 0 };
  let W = 0;
  let clock = 0;
  let beat = 0;
  let flash = 0;
  let fill = 0;
  let sparks: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  const robot = { x: 0, to: 0, dir: 1 as 1 | -1, moving: false, rest: 3 };

  const share = () => Math.min(1, Math.max(0, state().value / 100));
  const tip = () => Math.round(share() * W);
  /** it stands on the hot side and strikes the end; at the very start of the bar it stands beyond it */
  const work = () => (tip() > 22 ? { x: Math.min(W - 13, tip() - 11), dir: 1 as const } : { x: tip() + 13, dir: -1 as const });
  /** the cat takes the cold end, or the start of a bar that is nearly full */
  const catAt = () => (W - tip() > CAT + 16 ? W - CAT : 1);

  const size = () => {
    const width = canvas.clientWidth || 1;
    canvas.style.height = `${H * zoom}px`;
    const next = Math.ceil(width / zoom);
    if (next === W) return;
    W = next;
    for (const c of [canvas, body.c, glow.c]) {
      c.width = W;
      c.height = H;
    }
    fill = tip();
    robot.x = robot.to = work().x;
  };

  const ink = inks(canvas);
  const step = (dt: number) => {
    clock += dt;
    pointer.i += (pointer.to - pointer.i) * Math.min(1, dt * 6);
    const busy = state().working;
    fill += (tip() - fill) * Math.min(1, dt * 3);
    flash = Math.max(0, flash - dt * 5);
    if (busy) robot.to = work().x;
    else if (!robot.moving && (robot.rest -= dt) < 0) {
      const cat = catAt();
      robot.to = Math.round(cat > W / 2 ? rand(8, cat - 9) : rand(CAT + 10, W - 9));
      robot.rest = rand(5, 14);
    }
    const d = robot.to - robot.x;
    robot.moving = Math.abs(d) >= 0.5;
    if (robot.moving) {
      robot.dir = d > 0 ? 1 : -1;
      robot.x += Math.sign(d) * Math.min(Math.abs(d), 18 * dt);
      beat = 0;
    } else if (busy) {
      robot.dir = work().dir;
      const before = beat;
      beat = (beat + dt) % BEAT;
      if (before < LIFTED && beat >= LIFTED) {
        flash = 1;
        for (let i = 0; i < 6; i++) sparks.push({ x: robot.x + robot.dir * 12, y: GROUND - 1, vx: rand(-30, 30), vy: rand(-46, -14), life: rand(0.25, 0.65) });
      }
    }
    for (const s of sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 100 * dt;
      s.life -= dt;
    }
    sparks = sparks.filter((s) => s.life > 0 && s.y < GROUND);
  };

  const draw = () => {
    const { ramp, iron, warm } = heat(ink().color);
    const busy = state().working && !robot.moving;
    body.g.clearRect(0, 0, W, H);
    glow.g.clearRect(0, 0, W, H);
    const end = Math.round(fill);
    for (let x = 0; x < W; x++) {
      // notches every few pixels keep the bar readable as a scale
      if (x % 6 === 5) continue;
      const hot = x < end;
      const near = Math.max(0, 1 - Math.abs(x - end) / 16);
      const shimmer = Math.sin(clock * 2.3 + x * 0.55) * 0.05;
      const h = 0.3 + 0.32 * (x / Math.max(1, end)) + near * (0.12 + flash * 0.25) + shimmer;
      const color = hot ? ramp(Math.round(Math.min(1, h) * 9) / 9) : COLD;
      rect(glow.g, css(hot ? blend(color, [255, 255, 255], 0.16) : [58, 58, 62]), x, GROUND, 1, 1);
      rect(glow.g, css(color), x, GROUND + 1, 1, BAR - 2);
      rect(glow.g, css(blend(color, [0, 0, 0], 0.35)), x, GROUND + BAR - 1, 1, 1);
    }
    const cat = catAt();
    drawCat(body.g, cat, GROUND, busy, clock);
    const x = Math.round(robot.x);
    const d = robot.dir;
    const top = robotBody(body, glow, { x, y: GROUND, dir: d, pace: robot.moving ? Math.floor(clock * 8) % 4 : null, bob: busy || robot.moving ? 0 : Math.floor(clock * 1.3) % 2, eye: clock % 4.2 < 0.12 ? null : busy ? iron(0.75) : CALM });
    // mirrored by hand: from is the edge nearer to the robot
    const part = (color: string, from: number, y: number, w: number, h: number) => rect(body.g, color, d > 0 ? x + from : x - from - w + 1, y, w, h);
    if (busy && beat < LIFTED) {
      part("#cfc7be", 4, top - 1, 2, 3);
      part("#7d5232", 6, top - 6, 1, 7);
      part("#b3aba3", 4, top - 8, 6, 3);
    } else if (busy) {
      part("#cfc7be", 4, top + 4, 3, 2);
      part("#7d5232", 6, top + 6, 5, 1);
      part("#b3aba3", 10, top + 6, 4, 5);
    } else part("#cfc7be", 1, top + 1, 2, 4);
    for (const s of sparks) rect(glow.g, iron(0.4 + s.life), s.x, s.y, 1, 1);

    const lights: Light[] = [
      { x: x - d * 6, y: 2, r: 60, i: 0.95, c: [255, 236, 214] },
      { x: x + d * 10, y: GROUND, r: 30 + flash * 14, i: (fill > 4 ? 0.5 : 0.1) + flash * 0.9, c: warm },
      { x: cat + 8, y: 6, r: 40, i: 1.3, c: [255, 236, 214] },
    ];
    if (pointer.i > 0.02) lights.push({ x: pointer.x, y: pointer.y, r: 34, i: pointer.i * 0.7, c: [255, 226, 186] });
    // nothing lies behind the glow, so it has to cover the empty picture itself
    body.g.drawImage(glow.c, 0, 0);
    lightUp(screen, body, glow, lights, [0, 0, 0], () => 1);
  };

  size();
  draw();
  return picture(canvas, { size, step, draw, scale: () => zoom, pointer });
}
