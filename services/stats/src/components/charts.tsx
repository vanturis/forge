"use client";

import { useEffect, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { localHours, weekdayMeans } from "@/lib/activity";
import type { PlanCount, Platform, Totals } from "@/lib/db";
import { DOWNLOAD_KINDS } from "@/lib/downloads";
import { tokenSum, type HistoryDay } from "@/lib/history";
import { groupModels } from "@/lib/models";
import { compareVersions, newestVersion } from "@/lib/versions";
import { Skeleton } from "./blocks";
import { useI18n } from "./locale";
import { AnimatedNumber, Reveal } from "./motion";

// The live stats, from the whole to the detail: one panel with the six main figures, of which the chosen one is drawn
// per day; below it four groups of panels: who uses FORGE, what the AI works with, when, and the rest as lists.

/** Height of the plot area; the x-axis band comes below. The history across the page is taller. */
const PLOT_H = 150;
const HISTORY_H = 260;
/** A main figure glides to its next value until the one after it arrives (LIVE_EVERY_MS in live-stats.tsx). */
const GLIDE_MS = 9_500;
/** Periods of the history; the totals carry 30 days. */
const RANGES = [7, 14, 30] as const;
type Range = (typeof RANGES)[number];
/** Models with their own row; the rest is one row "Andere". */
const TOP_MODELS = 3;
/** Versions, plans and languages with their own row; the rest is one row "Andere". */
const TOP_SHARES = 4;
/** Legend order of the platforms; all four are always listed. */
const PLATFORMS: Platform[] = ["windows", "macos", "linux", "other"];
/** The main figures, each also the history that can be drawn. */
const MAIN = ["tokens", "sessions", "turns", "agents", "workTime", "cost"] as const;
type Main = (typeof MAIN)[number];
/** Days behind the weekday chart: four of every weekday. */
const WEEKDAY_DAYS = 28;

/** Clean 1-2-5 steps for an axis up to `max`, at most four steps. */
export function niceTicks(max: number): number[] {
  if (max <= 0) return [0];
  const steps = Array.from({ length: 13 }, (_, i) => [1, 2, 5].map((s) => s * 10 ** i)).flat();
  const step = steps.find((s) => max / s <= 3) ?? steps[steps.length - 1]!;
  const ticks: number[] = [];
  for (let v = 0; v < max + step; v += step) {
    ticks.push(v);
    if (v >= max) break;
  }
  return ticks;
}

function Panel({ title, sub, wide, children }: { title: string; sub?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <section className={wide ? "panel panel-wide" : "panel"} aria-label={title}>
      <h3>{title}</h3>
      {sub && <p className="panel-sub">{sub}</p>}
      <div className="panel-body">{children}</div>
    </section>
  );
}

function Group({ title, band, four, children }: { title: string; band?: boolean; four?: boolean; children: ReactNode }) {
  return (
    <section className={band ? "group band" : "group"} aria-label={title}>
      <h2>{title}</h2>
      <div className={four ? "panels panels-four" : "panels"}>{children}</div>
    </section>
  );
}

interface Point {
  key: string;
  value: number;
  /** tooltip: the value first, then what it belongs to */
  tip: [value: string, label: string];
  /** x-axis label at this point; null leaves it out */
  axis: string | null;
}

/** Axis frame with gridlines both ways and a tooltip; inside either columns or a line with the area below it. */
function DayPlot({ points, kind, label, height = PLOT_H }: { points: Point[]; kind: "columns" | "area"; label: string; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const { t, f } = useI18n();
  const n = points.length;
  const max = Math.max(0, ...points.map((p) => p.value));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1]! || 1;
  const y = (v: number) => height - (v / top) * height;
  const x = (i: number) => ((i + 0.5) / n) * 100;
  const tip = hover !== null ? points[hover] : null;
  const align = hover === null ? "" : hover < n * 0.15 ? " tip-start" : hover >= n * 0.85 ? " tip-end" : "";
  // The area follows the pointer over the whole plot; the columns are their own targets.
  const onAreaMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setHover(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * n))));
  };
  return (
    <div className="day-plot">
      <div className="y-axis" style={{ height: height }} aria-hidden>
        {ticks.map((v) => (
          <span key={v} style={{ top: y(v) }}>
            {f.axis(v)}
          </span>
        ))}
      </div>
      <div className="plot-wrap">
        <div
          className="plot"
          style={{ height: height }}
          onPointerMove={kind === "area" && max > 0 ? onAreaMove : undefined}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((v) => (
            <div key={v} className="gridline" style={{ top: y(v) }} aria-hidden />
          ))}
          {points.map((p, i) => p.axis && <div key={p.key} className="gridline-v" style={{ left: `${x(i)}%` }} aria-hidden />)}
          {max === 0 ? (
            <p className="chart-empty plot-empty">{t.stats.charts.empty}</p>
          ) : kind === "columns" ? (
            <div className={n <= 12 ? "bars bars-few" : "bars"}>
              {points.map((p, i) => (
                <div
                  key={p.key}
                  className={`col${hover === i ? " col-hover" : ""}`}
                  tabIndex={0}
                  role="img"
                  aria-label={`${p.tip[1]}: ${p.tip[0]}`}
                  onPointerEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                >
                  <span className="col-bar" style={{ height: p.value > 0 ? Math.max(2, (p.value / top) * height) : 0, "--i": i } as CSSProperties} />
                </div>
              ))}
            </div>
          ) : (
            <>
              <svg className="area" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" role="img" aria-label={label}>
                <defs>
                  <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" className="area-stop" stopOpacity="0.22" />
                    <stop offset="1" className="area-stop" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <path
                  className="area-fill"
                  d={`M${x(0)},${height} ${points.map((p, i) => `L${x(i)},${y(p.value)}`).join(" ")} L${x(n - 1)},${height} Z`}
                  fill="url(#area-fill)"
                />
                <path className="area-line" d={points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join(" ")} vectorEffect="non-scaling-stroke" />
              </svg>
              <span className="area-dot" style={{ left: `${x(n - 1)}%`, top: y(points[n - 1]!.value) }} aria-hidden />
              {hover !== null && hover !== n - 1 && <span className="area-dot area-dot-hover" style={{ left: `${x(hover)}%`, top: y(points[hover]!.value) }} aria-hidden />}
            </>
          )}
          {tip && hover !== null && (
            <div role="tooltip" className={`tooltip${align}`} style={{ left: `${x(hover)}%`, top: Math.max(0, y(tip.value) - 8) }}>
              <div className="tooltip-value">{tip.tip[0]}</div>
              <div className="tooltip-label">{tip.tip[1]}</div>
            </div>
          )}
        </div>
        <div className="x-axis" aria-hidden>
          {points.map(
            (p, i) =>
              p.axis && (
                <span key={p.key} style={{ left: `${x(i)}%` }}>
                  {p.axis}
                </span>
              ),
          )}
        </div>
      </div>
    </div>
  );
}

/** "Claude Opus 4.7" for the known families; anything else as it came. */
const modelName = (label: string) => (/^(Opus|Sonnet|Haiku|Fable) /.test(label) ? `Claude ${label}` : label);

interface ShareRow {
  key: string;
  label: ReactNode;
  value: number;
  /** hover text with the absolute number */
  title: string;
  /** shown at the right instead of the percentage */
  text?: string;
}

/** The first `top` rows, the rest summed into one row; nothing is cut when only one would be left over. */
function topRows(rows: ShareRow[], top: number, other: (value: number) => ShareRow): ShareRow[] {
  if (rows.length <= top + 1) return rows;
  return [...rows.slice(0, top), other(rows.slice(top).reduce((n, r) => n + r.value, 0))];
}

/** Label, share bar and percentage per row; `fine` shows small shares with a decimal. */
function ShareList({ rows, fine }: { rows: ShareRow[]; fine?: boolean }) {
  const { t, f } = useI18n();
  const total = rows.reduce((n, r) => n + r.value, 0);
  if (!total) return <p className="chart-empty card-empty">{t.stats.charts.empty}</p>;
  return (
    <ul className="shares">
      {rows.map((r, i) => (
        <li key={r.key} className="share" title={r.title}>
          <span className="share-label">{r.label}</span>
          <span className="share-track" aria-hidden>
            {r.value > 0 && <span className="share-fill" style={{ width: `${Math.max(1, (r.value / total) * 100)}%`, "--i": i } as CSSProperties} />}
          </span>
          <span className="share-value">{r.text ?? (fine ? f.percentFine(r.value, total) : f.percent(r.value, total))}</span>
        </li>
      ))}
    </ul>
  );
}

function TopModels({ totals }: { totals: Totals }) {
  const { t, f } = useI18n();
  const m = t.stats.charts;
  const rows = groupModels(totals.models).map((r) => ({ key: r.label, label: modelName(r.label), value: r.tokens, title: m.tokens(f.count(r.tokens)) }));
  return <ShareList rows={topRows(rows, TOP_MODELS, (value) => ({ key: "other", label: m.otherModels, value, title: m.tokens(f.count(value)) }))} />;
}

/** Who led the turns; versions before FORGE counted Codex and Antigravity only send the sum, which was all Claude Code. */
function Providers({ totals }: { totals: Totals }) {
  const { t, f } = useI18n();
  const c = totals.counters;
  const rows = [
    { key: "claude", label: "Claude Code", value: Math.max(0, c.claudeTurns - c.codexTurns - c.antigravityTurns) },
    { key: "codex", label: "Codex", value: c.codexTurns },
    { key: "antigravity", label: "Antigravity", value: c.antigravityTurns },
  ];
  return <ShareList fine rows={rows.sort((a, b) => b.value - a.value).map((r) => ({ ...r, title: t.stats.charts.turns(r.value, f.count(r.value)) }))} />;
}

/** How many installations use a provider at all; the bars overlap, many use more than one. */
function UsedProviders({ totals }: { totals: Totals }) {
  const { t, f } = useI18n();
  const m = t.stats.charts;
  const u = totals.usedProviders;
  const rows = [
    { key: "claude", label: "Claude Code", n: u.claude },
    { key: "codex", label: "Codex", n: u.codex },
    { key: "antigravity", label: "Antigravity", n: u.antigravity },
  ].sort((a, b) => b.n - a.n);
  return (
    <FigureList items={[...rows, { key: "several", label: m.severalProviders, n: u.several }].map((x) => ({ key: x.key, label: x.label, value: f.percent(x.n, totals.activeInstalls30d), sub: m.installs(x.n, f.count(x.n)) }))} />
  );
}

/** Today so far beside yesterday, and the best day of the last 30. */
function Records({ totals }: { totals: Totals }) {
  const { t, f } = useI18n();
  const m = t.stats.charts.records;
  const today = totals.history.at(-1);
  const best = totals.history.reduce<HistoryDay | null>((a, d) => (!a || d.tokens > a.tokens ? d : a), null);
  const c = totals.counters;
  if (!today || !best) return null;
  return (
    <FigureList
      items={[
        { key: "tokens", value: f.count(today.tokens), label: m.tokensToday, sub: m.utc },
        { key: "sessions", value: f.count(today.sessions), label: m.sessionsToday, sub: m.utc },
        { key: "agents", value: f.count(today.agentsStarted), label: m.agentsToday, sub: m.utc },
        { key: "new", value: f.count(today.newInstalls), label: m.newToday, sub: m.utc },
        { key: "best", value: f.count(best.tokens), label: m.bestDay(f.dayShort(best.day)), sub: m.bestDaySub },
        { key: "cache", value: f.percent(c.tokensCacheRead, c.tokensInput + c.tokensCacheRead + c.tokensCacheWrite), label: m.cache, sub: m.cacheSub },
      ]}
    />
  );
}

/** The four token kinds, most first: reading the cache is nearly all of it, which the plain sum hides. */
function TokenKinds({ totals }: { totals: Totals }) {
  const { t, f } = useI18n();
  const m = t.stats.charts;
  const c = totals.counters;
  const rows = [
    { key: "cacheRead", value: c.tokensCacheRead },
    { key: "cacheWrite", value: c.tokensCacheWrite },
    { key: "output", value: c.tokensOutput },
    { key: "input", value: c.tokensInput },
  ] as const;
  return <ShareList fine rows={[...rows].sort((a, b) => b.value - a.value).map((r) => ({ key: r.key, label: m.kinds[r.key], value: r.value, title: m.tokens(f.count(r.value)) }))} />;
}

/** Downloads per way with the absolute number; the share is the hover text. */
function DownloadShares({ totals }: { totals: Totals }) {
  const { t, f } = useI18n();
  const m = t.stats.charts;
  const d = totals.downloads;
  return <ShareList rows={DOWNLOAD_KINDS.map((k) => ({ key: k, label: m.downloadKinds[k], value: d.kinds[k], title: f.percent(d.kinds[k], d.total), text: f.count(d.kinds[k]) }))} />;
}

/** Known values in their order, then "Andere" for the rest and last the installations that sent none. */
function withUnknown(known: ShareRow[], unknown: number, other: (value: number) => ShareRow, unknownRow: (value: number) => ShareRow): ShareRow[] {
  const rows = topRows(known, unknown ? TOP_SHARES - 1 : TOP_SHARES, other);
  return unknown ? [...rows, unknownRow(unknown)] : rows;
}

/** The most used versions, newest first; the newest of all gets a mark. */
function Versions({ totals }: { totals: Totals }) {
  const { t, f } = useI18n();
  const m = t.stats.charts;
  const newest = newestVersion(totals.versions);
  const title = (n: number) => m.installs(n, f.count(n));
  const byCount = totals.versions.map((v) => ({
    key: v.version,
    label: (
      <>
        v{v.version}
        {v.version === newest && <span className="share-badge">{m.newest}</span>}
      </>
    ),
    value: v.installs,
    title: title(v.installs),
  }));
  const rows = topRows(byCount, TOP_SHARES, (value) => ({ key: "other", label: m.otherVersions, value, title: title(value) }));
  const own = rows.filter((r) => r.key !== "other").sort((a, b) => compareVersions(b.key, a.key));
  return <ShareList rows={[...own, ...rows.filter((r) => r.key === "other")]} />;
}

/** "ultra" is "Ultra", "max_40x" "Max 40x". */
export const planName = (plan: string) => plan.split("_").map((p, i) => (i === 0 ? p.charAt(0).toUpperCase() + p.slice(1) : p)).join(" ");

const PLAN_TABS = ["claude", "codex", "antigravity"] as const;

/** Plans per provider. Whose program does not name the plan has no tab until somebody reports one. */
function Plans({ totals }: { totals: Totals }) {
  const { t } = useI18n();
  const m = t.stats.charts;
  const [chosen, setChosen] = useState<(typeof PLAN_TABS)[number]>("claude");
  const tabs = PLAN_TABS.filter((id) => id !== "antigravity" || totals.otherPlans.antigravity.length > 0);
  return (
    <>
      <div className="ranges plan-tabs" role="group" aria-label={m.plans}>
        {tabs.map((id) => (
          <button key={id} type="button" aria-pressed={chosen === id} onClick={() => setChosen(id)}>
            {m.planOwners[id]}
          </button>
        ))}
      </div>
      <PlanShares key={chosen} plans={chosen === "claude" ? totals.plans : totals.otherPlans[chosen]} />
    </>
  );
}

function PlanShares({ plans }: { plans: PlanCount[] }) {
  const { t, f } = useI18n();
  const m = t.stats.charts;
  const title = (n: number) => m.installs(n, f.count(n));
  const known = plans.flatMap((p) => (p.plan ? [{ key: p.plan, label: planName(p.plan), value: p.installs, title: title(p.installs) }] : []));
  const unknown = plans.find((p) => !p.plan)?.installs ?? 0;
  return (
    <ShareList
      rows={withUnknown(
        known,
        unknown,
        (value) => ({ key: "other", label: m.otherPlans, value, title: title(value) }),
        (value) => ({ key: "unknown", label: m.unknownPlan, value, title: title(value) }),
      )}
    />
  );
}

function LanguageShares({ totals }: { totals: Totals }) {
  const { locale, t, f } = useI18n();
  const m = t.stats.charts;
  const names = new Intl.DisplayNames([locale], { type: "language" });
  const name = (code: string) => {
    try {
      return names.of(code) ?? code;
    } catch {
      return code;
    }
  };
  const title = (n: number) => m.installs(n, f.count(n));
  const known = totals.languages.flatMap((l) => (l.language ? [{ key: l.language, label: name(l.language), value: l.installs, title: title(l.installs) }] : []));
  const unknown = totals.languages.find((l) => !l.language)?.installs ?? 0;
  return (
    <ShareList
      rows={withUnknown(
        known,
        unknown,
        (value) => ({ key: "other", label: m.otherLanguages, value, title: title(value) }),
        (value) => ({ key: "unknown", label: m.unknownLanguage, value, title: title(value) }),
      )}
    />
  );
}

interface Figure {
  key: string;
  label: string;
  value: string;
  sub: string;
}

/** Figures as rows: what it is on the left, the number on the right; more about it on hover. */
function FigureList({ items }: { items: Figure[] }) {
  return (
    <dl className="figures">
      {items.map((it) => (
        <div key={it.key} className="figure" title={it.sub}>
          <dt>{it.label}</dt>
          <dd>{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The feature counters: own prompts, projects, agents, phone calls, tool calls, commits. */
function Features({ totals }: { totals: Totals }) {
  const { t, f } = useI18n();
  const m = t.stats.charts.figures;
  const c = totals.counters;
  return (
    <FigureList
      items={[
        { key: "prompts", value: f.count(c.userTurns), label: m.prompts, sub: m.promptsSub },
        { key: "projects", value: f.count(c.projectsCreated), label: m.projects, sub: m.projectsSub },
        { key: "agents", value: f.count(c.agentsStarted), label: m.agents, sub: m.agentsSub(f.count(c.agentsMerged)) },
        // The duration came with a later app version than the calls.
        { key: "phone", value: f.count(c.phoneCalls), label: m.phoneCalls, sub: c.phoneMs > 0 ? m.phoneMinutes(f.count(Math.round(c.phoneMs / 60_000))) : m.phoneCallsSub },
        { key: "toolCalls", value: f.count(c.toolCalls), label: m.toolCalls, sub: m.toolCallsSub },
        { key: "commits", value: f.count(c.commits), label: m.commits, sub: m.commitsSub },
      ]}
    />
  );
}

/** Means over everything counted; 0 while there is nothing to divide by. */
function Averages({ totals }: { totals: Totals }) {
  const { t, f } = useI18n();
  const m = t.stats.charts.averages;
  const c = totals.counters;
  const per = (a: number, b: number) => (b > 0 ? a / b : 0);
  return (
    <FigureList
      items={[
        { key: "tokens", value: f.count(Math.round(per(tokenSum(c), c.claudeTurns))), label: m.tokensPerTurn, sub: m.tokensPerTurnSub },
        { key: "cost", value: f.usd(per(c.costUsdCents, c.claudeTurns - c.codexTurns - c.antigravityTurns)), label: m.costPerTurn, sub: m.costPerTurnSub },
        { key: "time", value: `${f.minutes(per(c.claudeWorkMs, c.claudeTurns))} ${m.minutesUnit}`, label: m.timePerTurn, sub: m.timePerTurnSub },
        { key: "turns", value: f.decimal(per(c.claudeTurns, c.sessions)), label: m.turnsPerSession, sub: m.turnsPerSessionSub },
        { key: "merged", value: f.percent(c.agentsMerged, c.agentsStarted), label: m.merged, sub: m.mergedSub(f.count(c.agentsStarted)) },
        { key: "hours", value: f.hours(per(c.claudeWorkMs, totals.installs)), label: m.hoursPerInstall, sub: m.hoursPerInstallSub },
      ]}
    />
  );
}

/** Facts of the repository; GitHub may be out of reach, the numbers of FORGE are not. */
function ProjectFacts({ totals }: { totals: Totals }) {
  const { t, f } = useI18n();
  const m = t.stats.charts.project;
  const p = totals.project;
  if (!p) return <p className="chart-empty card-empty">{m.unavailable}</p>;
  return (
    <FigureList
      items={[
        { key: "stars", value: f.count(p.stars), label: m.stars, sub: m.starsSub },
        ...(p.commits !== null ? [{ key: "commits", value: f.count(p.commits), label: m.commits, sub: m.commitsSub }] : []),
        ...(p.latestVersion ? [{ key: "version", value: `v${p.latestVersion}`, label: m.version, sub: p.latestAt ? m.versionSub(f.date(p.latestAt)) : "" }] : []),
        { key: "license", value: "AGPL-3.0", label: m.license, sub: m.licenseSub },
      ]}
    />
  );
}

/** Radius of the ring in a 42 x 42 box, chosen so its circumference is 100 and dash lengths are percentages. */
const RING_R = 15.9155;

function Platforms({ totals }: { totals: Totals }) {
  const { t, f } = useI18n();
  const m = t.stats.charts;
  const count = (p: Platform) => totals.platforms.find((r) => r.platform === p)?.installs ?? 0;
  const total = PLATFORMS.reduce((n, p) => n + count(p), 0);
  const parts = PLATFORMS.map((p) => ({ platform: p, share: total ? (count(p) / total) * 100 : 0 })).filter((s) => s.share > 0);
  // A small gap between segments, none when one platform has it all.
  const gap = parts.length > 1 ? 0.8 : 0;
  let start = 0;
  return (
    <div className="platforms">
      <div className="ring">
        <svg viewBox="0 0 42 42" aria-hidden>
          <circle className="ring-track" cx="21" cy="21" r={RING_R} />
          {parts.map((s) => {
            const offset = 25 - start - gap / 2;
            start += s.share;
            return (
              <circle
                key={s.platform}
                className={`ring-seg seg-${s.platform}`}
                cx="21"
                cy="21"
                r={RING_R}
                strokeDasharray={`${Math.max(0, s.share - gap)} ${100 - Math.max(0, s.share - gap)}`}
                strokeDashoffset={offset}
              />
            );
          })}
        </svg>
        <div className="ring-center" title={`${f.count(total)} ${m.platformTotal(total)}`}>
          <span className="ring-value">{f.count(total)}</span>
        </div>
      </div>
      <ul className="legend">
        {PLATFORMS.map((p) => (
          <li key={p}>
            <i className={`legend-dot seg-${p}`} aria-hidden />
            <span className="legend-label">{m.platformNames[p]}</span>
            <span className="legend-value">{f.percent(count(p), total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Every day for a week, every second day for two weeks, else every 7th day counted back from today. */
const axisStep = (days: number) => (days <= 7 ? 1 : days <= 14 ? 2 : 7);

/** The visitor's whole hours ahead of UTC; 0 on the server and until the page is mounted. */
function useUtcOffset(): number {
  const [offset, setOffset] = useState(0);
  useEffect(() => setOffset(Math.round(-new Date().getTimezoneOffset() / 60)), []);
  return offset;
}

/** The last days of the history as points of a plot. */
function usePoints(history: HistoryDay[]) {
  const { t, f } = useI18n();
  const today = history[history.length - 1]?.day;
  const dayName = (day: string) => (day === today ? t.stats.charts.today(f.dayLong(day)) : f.dayLong(day));
  return (range: Range, value: (d: HistoryDay) => number, tip: (d: HistoryDay) => string): Point[] => {
    const days = history.slice(-range);
    return days.map((d, i) => ({ key: d.day, value: value(d), tip: [tip(d), dayName(d.day)], axis: (days.length - 1 - i) % axisStep(range) === 0 ? f.dayShort(d.day) : null }));
  };
}

/** The six main figures as tabs, and the history of the chosen one below them. */
export function Overview({ totals, children }: { totals: Totals; children?: ReactNode }) {
  const { t, f } = useI18n();
  const m = t.stats.charts;
  const c = totals.counters;
  const [main, setMain] = useState<Main>("tokens");
  const [range, setRange] = useState<Range>(30);
  const points = usePoints(totals.history);
  // The sum with its format, what a column is worth (dollars and hours for the axis) and what its tooltip says.
  const mains: Record<Main, { sum: number; format: (n: number) => string; unit?: string; value: (d: HistoryDay) => number; tip: (d: HistoryDay) => string }> = {
    // every token processed through FORGE, whatever started it, cache included
    tokens: { sum: tokenSum(c), format: f.running, value: (d) => d.tokens, tip: (d) => m.tokens(f.count(d.tokens)) },
    sessions: { sum: c.sessions, format: f.count, value: (d) => d.sessions, tip: (d) => m.units.sessions(d.sessions, f.count(d.sessions)) },
    turns: { sum: c.claudeTurns, format: f.count, value: (d) => d.claudeTurns, tip: (d) => m.turns(d.claudeTurns, f.count(d.claudeTurns)) },
    agents: { sum: c.agentsStarted, format: f.count, value: (d) => d.agentsStarted, tip: (d) => m.units.agents(d.agentsStarted, f.count(d.agentsStarted)) },
    workTime: { sum: c.claudeWorkMs, format: f.hours, unit: t.stats.tiles.hoursUnit, value: (d) => d.claudeWorkMs / 3_600_000, tip: (d) => m.units.hours(f.hours(d.claudeWorkMs)) },
    // what the SDK reports per run: the price of the tokens at API rates, also for subscriptions
    cost: { sum: c.costUsdCents, format: f.usd, value: (d) => d.costUsdCents / 100, tip: (d) => f.usd(d.costUsdCents) },
  };
  return (
    <div className="band overview-band">
    {children}
    <section className="overview" aria-label={m.perDay}>
      <div className="mains">
        {MAIN.map((key) => (
          <button key={key} type="button" aria-pressed={main === key} onClick={() => setMain(key)}>
            <span>{m.metrics[key]}</span>
            <strong>
              <AnimatedNumber value={mains[key].sum} format={mains[key].format} glide={GLIDE_MS} />
              {mains[key].unit && <small>{mains[key].unit}</small>}
            </strong>
          </button>
        ))}
      </div>
      <Reveal>
        <div className="overview-head">
          <p>
            {m.metrics[main]}, {m.perDay}
            {main === "cost" && <span> ({t.stats.tiles.costSub})</span>}
          </p>
          <div className="ranges" role="group" aria-label={m.range}>
            {RANGES.map((r) => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>
                {t.stats.days(r)}
              </button>
            ))}
          </div>
        </div>
        <DayPlot height={HISTORY_H} kind="columns" label={`${m.perDay}: ${m.metrics[main]}`} points={points(range, mains[main].value, mains[main].tip)} />
      </Reveal>
    </section>
    </div>
  );
}

export function StatsCharts({ totals }: { totals: Totals }) {
  const { t, f } = useI18n();
  const m = t.stats.charts;
  const g = t.stats.groups;
  const offset = useUtcOffset();
  const points = usePoints(totals.history);
  const hours = localHours(
    Array.from({ length: 24 }, (_, h) => totals.hours[h] ?? { tokens: 0, turns: 0 }),
    offset,
  );
  const weekdays = weekdayMeans(totals.history.slice(-WEEKDAY_DAYS).map((d) => ({ day: d.day, value: d.tokens })));

  return (
    <Reveal>
      <Group title={g.users}>
        <Panel title={m.installMetrics.active} wide>
          <DayPlot kind="area" label={m.installMetrics.active} points={points(30, (d) => d.activeInstalls, (d) => m.installs(d.activeInstalls, f.count(d.activeInstalls)))} />
          <dl className="chart-facts">
            {(
              [
                [m.installsChart, totals.installs],
                [m.activeFacts.day, totals.activeInstalls24h],
                [m.activeFacts.week, totals.activeInstalls7d],
                [m.activeFacts.month, totals.activeInstalls30d],
              ] as const
            ).map(([label, n]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{f.count(n)}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        <Panel title={m.platforms}>
          <Platforms totals={totals} />
        </Panel>
        <Panel title={m.versions}>
          <Versions totals={totals} />
        </Panel>
        <Panel title={m.languages}>
          <LanguageShares totals={totals} />
        </Panel>
        <Panel title={m.downloads}>
          <DownloadShares totals={totals} />
        </Panel>
      </Group>
      <Group title={g.claude} band>
        <Panel title={m.providers}>
          <Providers totals={totals} />
        </Panel>
        <Panel title={m.topModels} wide>
          <TopModels totals={totals} />
        </Panel>
        <Panel title={m.usedProviders}>
          <UsedProviders totals={totals} />
        </Panel>
        <Panel title={m.tokenKinds}>
          <TokenKinds totals={totals} />
        </Panel>
        <Panel title={m.plans}>
          <Plans totals={totals} />
        </Panel>
      </Group>
      <Group title={g.time}>
        <Panel title={m.hours} sub={m.hoursSub} wide>
          <DayPlot
            kind="columns"
            label={m.hours}
            points={hours.map((h, i) => ({
              key: String(i),
              value: h.tokens,
              tip: [m.tokens(f.count(h.tokens)), m.hourRange(f.hour(i), f.hour((i + 1) % 24))],
              axis: i % 6 === 0 ? f.hour(i) : null,
            }))}
          />
        </Panel>
        <Panel title={m.weekdays} sub={m.weekdaysSub}>
          <DayPlot
            kind="columns"
            label={m.weekdays}
            points={weekdays.map((v, i) => ({ key: String(i), value: v, tip: [m.tokens(f.count(Math.round(v))), m.weekdayAverage(f.weekday(i, true))], axis: f.weekday(i) }))}
          />
        </Panel>
      </Group>
      <Group title={g.more} band four>
        <Panel title={m.records.title}>
          <Records totals={totals} />
        </Panel>
        <Panel title={m.figures.title}>
          <Features totals={totals} />
        </Panel>
        <Panel title={m.averages.title}>
          <Averages totals={totals} />
        </Panel>
        <Panel title={m.project.title}>
          <ProjectFacts totals={totals} />
        </Panel>
      </Group>
    </Reveal>
  );
}

const SkeletonPlot = ({ seed, columns = 30, height = PLOT_H }: { seed: number; columns?: number; height?: number }) => (
  <div className="day-plot">
    <div className="y-axis" style={{ height }} />
    <div className="plot-wrap">
      <div className="plot" style={{ height }}>
        <div className={columns <= 12 ? "bars bars-few" : "bars"}>
          {Array.from({ length: columns }, (_, i) => (
            <div key={i} className="col">
              <span className="col-bar skeleton-bar" style={{ height: `${12 + ((i * 37 + seed * 11) % 70)}%` }} />
            </div>
          ))}
        </div>
      </div>
      <div className="x-axis" />
    </div>
  </div>
);

/** Placeholders in the shape of the page: same titles, figures, columns, bars and lists in gray. */
export function StatsSkeleton({ live }: { live: ReactNode }) {
  const { t } = useI18n();
  const m = t.stats.charts;
  const g = t.stats.groups;
  const rows = (n: number) => (
    <ul className="shares">
      {Array.from({ length: n }, (_, i) => (
        <li key={i} className="share">
          <span className="share-label">
            <Skeleton width={`${55 + ((i * 13) % 30)}%`} />
          </span>
          <span className="share-track">
            <span className="share-fill skeleton-bar" style={{ width: `${Math.max(12, 70 - i * 18)}%` }} />
          </span>
          <span className="share-value">
            <Skeleton width="2rem" />
          </span>
        </li>
      ))}
    </ul>
  );
  const figures = (n: number) => (
    <dl className="figures">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="figure">
          <dt>
            <Skeleton width={`${50 + ((i * 17) % 35)}%`} />
          </dt>
          <dd>
            <Skeleton width="3.5rem" />
          </dd>
        </div>
      ))}
    </dl>
  );
  const lists = (titles: string[], body: () => ReactNode) => titles.map((title) => <Panel key={title} title={title}>{body()}</Panel>);
  return (
    <div aria-busy>
      <div className="band overview-band">
      {live}
      <section className="overview">
        <div className="mains">
          {MAIN.map((key) => (
            <div key={key}>
              <span>{m.metrics[key]}</span>
              <strong>
                <Skeleton width="70%" />
              </strong>
            </div>
          ))}
        </div>
        <div className="overview-head">
          <Skeleton width="9rem" />
        </div>
        <SkeletonPlot seed={0} height={HISTORY_H} />
      </section>
      </div>
      <Group title={g.users}>
        <Panel title={m.installMetrics.active} wide>
          <SkeletonPlot seed={1} />
          <dl className="chart-facts">
            <Skeleton width="60%" />
          </dl>
        </Panel>
        {lists([m.platforms, m.versions, m.languages, m.downloads], () => rows(4))}
      </Group>
      <Group title={g.claude} band>
        <Panel title={m.providers}>{rows(3)}</Panel>
        <Panel title={m.topModels} wide>
          {rows(4)}
        </Panel>
        <Panel title={m.usedProviders}>{figures(4)}</Panel>
        <Panel title={m.tokenKinds}>{rows(4)}</Panel>
        <Panel title={m.plans}>{rows(4)}</Panel>
      </Group>
      <Group title={g.time}>
        <Panel title={m.hours} sub={m.hoursSub} wide>
          <SkeletonPlot seed={2} columns={24} />
        </Panel>
        <Panel title={m.weekdays} sub={m.weekdaysSub}>
          <SkeletonPlot seed={3} columns={7} />
        </Panel>
      </Group>
      <Group title={g.more} band four>{lists([m.records.title, m.figures.title, m.averages.title, m.project.title], () => figures(5))}</Group>
    </div>
  );
}
