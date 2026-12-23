"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion, useInView, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import { useStill } from "./still";
import { Check, Folder, GitBranch, Phone, Search, Settings2, ShieldAlert } from "lucide-react";
import { useI18n } from "../locale";

const EASE = [0.22, 1, 0.36, 1] as const;

/** Counts 0, 1, … length-1 and over again while the element is on screen; stands at `rest` with reduced motion. */
function useLoop(times: readonly number[], rest: number) {
  const ref = useRef<HTMLDivElement>(null);
  const still = useStill();
  const visible = useInView(ref, { amount: 0.4 });
  const [i, setI] = useState(0);
  useEffect(() => {
    if (still || !visible) return;
    const timer = setTimeout(() => setI((i + 1) % times.length), times[i]);
    return () => clearTimeout(timer);
  }, [i, still, visible, times]);
  return { ref, i: still ? rest : i };
}

// ---- parallel agents: branches leave the main line, get their commits and come back

interface Branch {
  name: string;
  /** the program that works on it */
  program: string;
  path: string;
  dots: [number, number][];
  label: [number, number];
  /** part of the scroll progress in which it is drawn */
  range: [number, number];
}

const WIDE: Branch[] = [
  { name: "agent/testimonials", program: "Claude Code", path: "M120 200 C190 200 190 70 270 70 H700 C780 70 780 200 850 200", dots: [[350, 70], [470, 70], [600, 70]], label: [270, 42], range: [0.05, 0.75] },
  { name: "agent/faq", program: "Codex", path: "M210 200 C270 200 270 135 340 135 H560 C630 135 630 200 690 200", dots: [[400, 135], [500, 135]], label: [340, 112], range: [0.15, 0.6] },
  { name: "agent/trusted-by", program: "Antigravity", path: "M260 200 C340 200 340 330 430 330 H830 C920 330 920 200 1000 200", dots: [[520, 330], [650, 330], [760, 330]], label: [430, 370], range: [0.2, 0.92] },
];

/** Phones: from top to bottom, staggered so each name stands beside its own line. */
const NARROW: Branch[] = [
  { name: "agent/testimonials", program: "Claude Code", path: "M60 30 C60 75 130 65 130 110 V170 C130 215 60 205 60 250", dots: [[130, 112], [130, 165]], label: [150, 117], range: [0.05, 0.5] },
  { name: "agent/faq", program: "Codex", path: "M60 120 C60 190 190 180 190 240 V300 C190 350 60 340 60 390", dots: [[190, 242], [190, 298]], label: [210, 275], range: [0.2, 0.72] },
  { name: "agent/trusted-by", program: "Antigravity", path: "M60 270 C60 325 130 325 130 375 V435 C130 480 60 470 60 515", dots: [[130, 377], [130, 432]], label: [150, 410], range: [0.45, 0.93] },
];

function BranchLine({ branch, progress, narrow }: { branch: Branch; progress: MotionValue<number>; narrow: boolean }) {
  const merged = useI18n().t.landing.agents.merged;
  const [a, b] = branch.range;
  const pathLength = useTransform(progress, [a, b], [0, 1]);
  const label = useTransform(progress, [a + 0.06, a + 0.16], [0, 1]);
  const done = useTransform(progress, [b - 0.02, b + 0.05], [0, 1]);
  return (
    <g>
      <motion.path d={branch.path} className="graph-branch" style={{ pathLength }} />
      {branch.dots.map(([x, y], i) => (
        <Dot key={i} x={x} y={y} progress={progress} at={a + ((b - a) * (i + 1.3)) / (branch.dots.length + 2.2)} />
      ))}
      <motion.text x={branch.label[0]} y={branch.label[1]} className="graph-label" style={{ opacity: label }}>
        {branch.name}
      </motion.text>
      <motion.text x={branch.label[0]} y={branch.label[1] + (narrow ? 18 : -20)} className="graph-program" style={{ opacity: label }}>
        {branch.program}
      </motion.text>
      {!narrow && (
        <motion.text x={branch.label[0] + branch.name.length * 8.6 + 18} y={branch.label[1]} className="graph-merged" style={{ opacity: done }}>
          {merged}
        </motion.text>
      )}
    </g>
  );
}

function Dot({ x, y, progress, at }: { x: number; y: number; progress: MotionValue<number>; at: number }) {
  const r = useTransform(progress, [at, at + 0.04], [0, 6]);
  const opacity = useTransform(progress, [at, at + 0.005], [0, 1]);
  return <motion.circle cx={x} cy={y} className="graph-dot" style={{ r, opacity }} />;
}

function Graph({ branches, main, box, className }: { branches: Branch[]; main: string; box: string; className: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const still = useStill();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.8", "end 0.65"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 90, damping: 26, mass: 0.5 });
  const done = useTransform(() => (still ? 1 : smooth.get()));
  // the wide line runs through the whole window, a third of it is left of the graph
  const mainLength = useTransform(done, [0, 1], [className.includes("narrow") ? 0.08 : 0.35, 1]);
  return (
    <div ref={ref} className={className} aria-hidden>
      <svg viewBox={box}>
        {/* what is still to be drawn lies below everything */}
        {[main, ...branches.map((b) => b.path)].map((d) => (
          <path key={d} d={d} className="graph-track" />
        ))}
        <motion.path d={main} className="graph-main" style={{ pathLength: mainLength }} />
        {branches.map((b) => (
          <BranchLine key={b.name} branch={b} progress={done} narrow={className.includes("narrow")} />
        ))}
      </svg>
    </div>
  );
}

export function AgentsGraph() {
  return (
    <div className="graph">
      <Graph branches={WIDE} main="M-1200 200 H2320" box="0 0 1120 390" className="graph-wide" />
      <Graph branches={NARROW} main="M60 -40 V600" box="0 0 360 540" className="graph-narrow" />
    </div>
  );
}

// ---- approval: the question turns into a yes

const APPROVAL_TIMES = [2400, 2800] as const;

export function Approval() {
  const a = useI18n().t.landing.approval;
  const { ref, i } = useLoop(APPROVAL_TIMES, 1);
  const allowed = i === 1;
  return (
    <div className="ask" ref={ref} data-allowed={allowed} aria-hidden>
      <code>npm install prettier</code>
      <span className="ask-state">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.b key={i} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.3, ease: EASE }}>
            {allowed ? <Check /> : <ShieldAlert />}
            {allowed ? a.allowed : a.question}
          </motion.b>
        </AnimatePresence>
      </span>
    </div>
  );
}

// ---- permission profiles: the four levels take turns

const PROFILE_TIMES = [2600, 2600, 2600, 2600] as const;

export function Profiles() {
  const { items } = useI18n().t.landing.profiles;
  const { ref, i } = useLoop(PROFILE_TIMES, 1);
  return (
    <div className="profiles" ref={ref}>
      <ul>
        {items.map((item, n) => (
          <li key={item.name} data-on={n <= i} data-now={n === i}>
            <i />
            {item.name}
          </li>
        ))}
      </ul>
      <p key={i}>{items[i]!.text}</p>
    </div>
  );
}

// ---- search: a word is typed, the list follows

const SEARCH_TIMES = [900, 220, 220, 3000] as const;

export function Palette() {
  const s = useI18n().t.landing.search;
  const { ref, i } = useLoop(SEARCH_TIMES, 3);
  const typed = "git".slice(0, i);
  const icons = { action: Settings2, project: Folder, git: GitBranch } as const;
  const items = s.items.filter((item) => item.label.toLowerCase().includes(typed));
  return (
    <div className="palette" ref={ref} aria-hidden>
      <div className="palette-input">
        <Search />
        <span>
          {typed}
          <i className="caret" />
        </span>
        <kbd>{s.key}</kbd>
      </div>
      <ul>
        <AnimatePresence initial={false} mode="popLayout">
          {items.slice(0, 3).map((item, n) => {
            const Icon = icons[item.icon];
            return (
              <motion.li
                key={item.label}
                layout
                data-first={n === 0}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28, ease: EASE }}
              >
                <Icon /> {item.label} <small>{item.hint}</small>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </div>
  );
}

// ---- phone: two sentences of a call, the voice as bars

const CALL_TIMES = [900, 2200, 3600] as const;
const BARS = [0.3, 0.55, 0.8, 0.45, 1, 0.65, 0.9, 0.4, 0.75, 0.5, 0.95, 0.6, 0.35, 0.7, 0.45, 0.85, 0.5, 0.3];

export function Call() {
  const c = useI18n().t.landing.phone;
  const { ref, i } = useLoop(CALL_TIMES, 2);
  return (
    <div className="call" ref={ref} aria-hidden>
      <div className="call-head">
        <span className="call-icon">
          <Phone />
        </span>
        <span className="call-bars" data-on={i > 0}>
          {BARS.map((h, n) => (
            <i key={n} style={{ height: `${h * 100}%`, animationDelay: `${n * -170}ms` }} />
          ))}
        </span>
      </div>
      <div className="call-lines">
        <AnimatePresence initial={false}>
          {i >= 1 && (
            <motion.p key="you" className="call-you" initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease: EASE }}>
              {c.you}
            </motion.p>
          )}
          {i >= 2 && (
            <motion.p key="forge" className="call-forge" initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease: EASE }}>
              {c.forge}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ---- color schemes: a click recolors the page

/** The presets of the app (packages/protocol/src/design.ts): backdrop, main area, surface, text, accent, success. */
const SCHEMES = [
  ["FORGE", "#0b0b0c", "#131314", "#19191a", "#ececee", "#f97316", "#3fb97a"],
  ["Gruvbox", "#0e0d0c", "#171514", "#1e1c1a", "#ebdbb2", "#fabd2f", "#b8bb26"],
  ["Vampire", "#0b0c12", "#13141d", "#191a26", "#f8f8f2", "#bd93f9", "#50fa7b"],
  ["Nord", "#0b0e13", "#13171e", "#191e27", "#eceff4", "#88c0d0", "#a3be8c"],
  ["Tokyo Night", "#0a0b11", "#11121a", "#171822", "#c8d1f7", "#7aa2f7", "#9ece6a"],
  ["Catppuccin", "#0b0b11", "#12121b", "#181824", "#cdd6f4", "#cba6f7", "#a6e3a1"],
  ["Solarized", "#001015", "#00181f", "#022129", "#eee8d5", "#2aa198", "#859900"],
  ["Everforest", "#0c0f10", "#141819", "#1a1f20", "#dbd0b6", "#a7c080", "#83c092"],
  ["Rosé Pine", "#0b0a10", "#121019", "#181622", "#e0def4", "#ebbcba", "#9ccfd8"],
] as const;

/** Every colour token of the page that follows from a scheme. */
function tokens([, backdrop, bg, surface, fg, accent, success]: (typeof SCHEMES)[number]): Record<string, string> {
  const mix = (share: number) => `color-mix(in srgb, ${fg} ${share}%, ${bg})`;
  return {
    "--color-bg": backdrop,
    "--color-surface": bg,
    "--color-surface-2": surface,
    "--color-surface-3": mix(12),
    "--color-border": mix(10),
    "--color-border-strong": mix(20),
    "--color-fg": fg,
    "--color-fg-soft": mix(74),
    "--color-muted": mix(66),
    "--color-subtle": mix(46),
    "--color-accent": accent,
    "--color-accent-strong": `color-mix(in srgb, ${accent} 86%, black)`,
    "--color-accent-soft": `color-mix(in srgb, ${accent} 12%, transparent)`,
    // the other accents are light: dark text on them
    "--color-accent-fg": "#111112",
    "--color-success": success,
  };
}

export function Schemes() {
  const s = useI18n().t.landing.schemes;
  const [on, setOn] = useState(0);
  const choose = (i: number) => {
    setOn(i);
    const style = document.documentElement.style;
    for (const [name, value] of Object.entries(tokens(SCHEMES[i]!))) {
      // FORGE's own colours stand in globals.css
      if (i === 0) style.removeProperty(name);
      else style.setProperty(name, value);
    }
  };
  // Only this page is recolored; the next one starts in FORGE's colours.
  useEffect(
    () => () => {
      for (const name of Object.keys(tokens(SCHEMES[0]))) document.documentElement.style.removeProperty(name);
    },
    [],
  );
  return (
    <div className="schemes" role="group" aria-label={s.title}>
      {SCHEMES.map(([name, , , , , accent], i) => (
        <button key={name} type="button" aria-pressed={on === i} onClick={() => choose(i)} style={{ "--own": accent } as CSSProperties}>
          {name}
        </button>
      ))}
    </div>
  );
}
