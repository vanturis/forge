import { useState, type CSSProperties, type ReactNode } from "react";
import { BarChart3, Copy, Table2 } from "lucide-react";
import { forgeUsageLabel, formatDuration, formatTokens, type DailyReportUsage } from "@forge/protocol";
import { contextItems, copyText } from "@/lib/context-menu";
import { cn } from "@/lib/utils";
import { ACTIVE_NAV } from "@/components/ui/bar";
import { Button } from "@/components/ui/button";
import { InfoTip, Tooltip } from "@/components/ui/misc";
import { HEAT, PixelBar } from "@/components/ui/pixel-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/i18n";
import { dayLabel, shortDay } from "./report-days";

const ICON = "h-3.5 w-3.5";
const MIN = 60_000;
/** Height of the plot area; the x-axis band comes on top. */
const PLOT_H = 152;
/** Edge of one square, as in .iron-up (styles.css): columns grow in whole squares, the smallest value still gets one. */
const CELL = 4;
const squares = (px: number) => (px > 0 ? Math.max(1, Math.round(px / CELL)) * CELL : 0);

/** Clean steps for an axis up to `max`: 1-2-5 for counts, whole minutes and hours for durations. */
export function niceTicks(max: number, kind: "duration" | "count"): number[] {
  if (max <= 0) return [0];
  const steps =
    kind === "duration"
      ? [1, 2, 5, 10, 15, 20, 30, 60, 120, 180, 240, 360, 720].map((m) => m * MIN)
      : Array.from({ length: 13 }, (_, i) => [1, 2, 5].map((s) => s * 10 ** i)).flat();
  const step = steps.find((s) => max / s <= 4) ?? steps[steps.length - 1]!;
  const ticks: number[] = [];
  for (let v = 0; v < max + step; v += step) {
    ticks.push(v);
    if (v >= max) break;
  }
  return ticks;
}

/** A chart with title, its table twin (toggle and right-click) and a way to copy its values. */
function ChartCard({ title, sub, actions, rows, children, className }: { title: string; sub?: ReactNode; actions?: ReactNode; rows: Array<[string, string]>; children: ReactNode; className?: string }) {
  const [table, setTable] = useState(false);
  const copy = () => copyText(rows.map((r) => r.join("\t")).join("\n"));
  return (
    <section
      aria-label={title}
      className={cn("flex min-w-0 flex-col rounded-xl border border-border bg-surface p-5", className)}
      onContextMenu={contextItems(() => [
        { label: table ? t.report.charts.showAsChart : t.report.charts.showAsTable, icon: table ? <BarChart3 className={ICON} /> : <Table2 className={ICON} />, onSelect: () => setTable(!table) },
        { label: t.report.charts.copyValues, icon: <Copy className={ICON} />, onSelect: copy },
      ])}
    >
      <div className="mb-3 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-body font-semibold text-fg">{title}</h3>
          {sub && <p className="text-caption text-muted">{sub}</p>}
        </div>
        {actions}
        <Tooltip content={table ? t.report.charts.asChart : t.report.charts.asTable}>
          <Button size="icon-sm" variant="ghost" aria-label={table ? t.report.charts.chartLabel(title) : t.report.charts.tableLabel(title)} aria-pressed={table} onClick={() => setTable(!table)}>
            {table ? <BarChart3 className={ICON} /> : <Table2 className={ICON} />}
          </Button>
        </Tooltip>
      </div>
      {table ? (
        <div className="max-h-56 overflow-auto">
          <table className="w-full text-small">
            <tbody>
              {rows.map(([k, v]) => (
                <tr key={k} className="line-b last:bg-none">
                  <td className="py-1 pr-3 text-muted">{k}</td>
                  <td className="py-1 text-right tabular-nums text-fg">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

interface Column {
  key: string;
  value: number;
  /** tooltip: the value first, then what it belongs to */
  tip: [value: string, label: string];
  /** x-axis label under this column; null leaves the slot empty */
  axis: string | null;
  /** the column the chart is about (selected day); the others step back */
  emphasis?: boolean;
}

/**
 * Columns of glowing iron like the ones in the picture of the page, dotted grid, tooltip on hover and focus.
 * One series: no legend, the card title names it.
 */
function Columns({ columns, kind, emphasize, onSelect }: { columns: Column[]; kind: "duration" | "count"; emphasize?: boolean; onSelect?: (key: string) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const ticks = niceTicks(Math.max(...columns.map((c) => c.value)), kind);
  const top = ticks[ticks.length - 1]! || 1;
  const tickLabel = (v: number) => (kind === "duration" ? (v ? formatDuration(v) : "0") : formatTokens(v));
  const tip = hover !== null ? columns[hover] : null;
  return (
    <div className="flex gap-2">
      <div className="relative w-12 shrink-0 text-right text-2xs tabular-nums text-subtle" style={{ height: PLOT_H }} aria-hidden>
        {ticks.map((v) => (
          <span key={v} className="absolute right-0 -translate-y-1/2 whitespace-nowrap" style={{ top: PLOT_H - (v / top) * PLOT_H }}>
            {tickLabel(v)}
          </span>
        ))}
      </div>
      <div className="relative min-w-0 flex-1">
        <div className="relative" style={{ height: PLOT_H }}>
          {ticks.map((v) => (
            <div key={v} className="iron-grid absolute inset-x-0 h-px" style={{ top: PLOT_H - (v / top) * PLOT_H }} aria-hidden />
          ))}
          <div className="absolute inset-0" style={{ "--n": columns.length } as CSSProperties} onPointerLeave={() => setHover(null)}>
            {columns.map((c, i) => {
              const Tag = onSelect ? "button" : "div";
              return (
                <Tag
                  key={c.key}
                  type={onSelect ? "button" : undefined}
                  tabIndex={0}
                  aria-label={`${c.tip[1]}: ${c.tip[0]}`}
                  onPointerEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  onClick={onSelect ? () => onSelect(c.key) : undefined}
                  style={{ "--i": i } as CSSProperties}
                  className={cn("iron-col group flex items-end justify-center focus:outline-none", onSelect && "cursor-pointer")}
                >
                  <span
                    className={cn(
                      "block w-[round(down,72%,4px)] min-w-1 max-w-6 transition-opacity duration-120 group-focus-visible:ring-2 group-focus-visible:ring-fg/40",
                      emphasize && !c.emphasis ? "iron-cold" : "iron-up",
                      hover !== null && hover !== i && "opacity-55",
                    )}
                    style={{ height: squares((c.value / top) * PLOT_H) }}
                  />
                </Tag>
              );
            })}
          </div>
          {tip && hover !== null && (
            <div
              role="tooltip"
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border border-border-strong bg-surface-3 px-2 py-1 shadow-lg"
              style={{ left: `${((hover + 0.5) / columns.length) * 100}%`, top: Math.max(0, PLOT_H - (tip.value / top) * PLOT_H - 6) }}
            >
              <div className="text-small font-semibold text-fg">{tip.tip[0]}</div>
              <div className="text-caption text-muted">{tip.tip[1]}</div>
            </div>
          )}
        </div>
        <div className="mt-2 flex text-2xs tabular-nums text-subtle" aria-hidden>
          {columns.map((c) => (
            <span key={c.key} className={cn("min-w-0 flex-1 overflow-visible whitespace-nowrap text-center", c.emphasis && emphasize && "font-medium text-fg")}>
              {c.axis ?? ""}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A share as a rod of iron; the numbers stand beside its name. */
function Rod({ share }: { share: number }) {
  return (
    <div className="h-2 w-full bg-surface-2" aria-hidden>
      {share > 0 && <div className="iron-right h-full" style={{ width: `max(4px, round(${share * 100}%, 4px))` }} />}
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-small text-muted">{label}</div>
      <div className="text-title font-semibold leading-tight tracking-tight tabular-nums text-fg">{value}</div>
      <div className="truncate text-caption text-subtle">{sub}</div>
    </div>
  );
}

const SPLIT = [
  { key: "out", label: t.report.charts.splitOut, heat: "hot" },
  { key: "in", label: t.report.charts.splitIn, heat: "dim" },
] as const;

/**
 * Working time as the hero figure. Tokens: the new ones (written and read for the first time) as the big
 * number; the context read from the cache again on every request stays apart, with its average per request.
 */
export function UsageHeadline({ u }: { u: DailyReportUsage }) {
  const parts = { out: u.outputTokens, in: u.inputTokens + u.cacheWriteTokens };
  const fresh = parts.out + parts.in;
  const h = t.report.charts.headline;
  return (
    <div className="grid gap-3 @4xl/page:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section aria-label={h.workAria} className="rounded-xl border border-border bg-surface p-5">
        <div className="text-body font-medium text-muted">{h.worked}</div>
        <div className="mt-1.5 text-[40px] font-semibold leading-none tracking-tight text-fg">{formatDuration(u.workMs)}</div>
        <div className="mt-5 grid grid-cols-3 gap-3">
          <Kpi label={h.clockActive} value={formatDuration(u.activeMs)} sub={u.peakParallel > 1 ? h.peakParallel(u.peakParallel) : h.sequential} />
          <Kpi label={h.agents} value={formatDuration(u.agentWorkMs)} sub={u.workMs ? h.shareOfTime(Math.round((u.agentWorkMs / u.workMs) * 100)) : h.none} />
          <Kpi label={h.turns} value={String(u.turns)} sub={u.apiCalls ? h.requests(u.apiCalls) : u.turns ? h.perTurn(formatDuration(u.workMs / u.turns)) : h.none} />
        </div>
      </section>
      <section aria-label={h.tokensAria} className="flex flex-col rounded-xl border border-border bg-surface p-5">
        <div className="text-body font-medium text-muted">{h.newTokens}</div>
        <div className="mt-1.5 text-[40px] font-semibold leading-none tracking-tight text-fg">{formatTokens(fresh)}</div>
        <PixelBar
          rows={2}
          className="mt-4"
          label={SPLIT.map((x) => `${x.label} ${formatTokens(parts[x.key])}`).join(", ")}
          parts={fresh > 0 ? SPLIT.map((x) => ({ value: parts[x.key], heat: x.heat })) : [{ value: 1, heat: "cold" }]}
        />
        <div className="mt-2.5 grid grid-cols-3 gap-3">
          {SPLIT.map((x) => (
            <div key={x.key} className="min-w-0">
              <div className="flex items-center gap-1.5 truncate text-caption text-muted">
                <span className={cn("h-2 w-2 shrink-0 bg-current", HEAT[x.heat])} aria-hidden />
                {x.label}
              </div>
              <div className="text-ui font-semibold text-fg">{formatTokens(parts[x.key])}</div>
              <div className="text-caption text-subtle">{h.percent(fresh ? Math.round((parts[x.key] / fresh) * 100) : 0)}</div>
            </div>
          ))}
          <div className="min-w-0 border-l border-border pl-3">
            <div className="flex items-center gap-1 text-caption text-muted">
              <span className="truncate">{h.cacheContext}</span>
              <InfoTip>{h.cacheNote}</InfoTip>
            </div>
            <div className="text-ui font-semibold text-fg">{formatTokens(u.cacheReadTokens)}</div>
            <div className="truncate text-caption text-subtle">{u.apiCalls ? h.cachePerRequest(formatTokens(u.cacheReadTokens / u.apiCalls)) : h.notInTotal}</div>
          </div>
        </div>
        {u.forge.calls > 0 && <p className="mt-auto pt-4 text-caption text-subtle">{h.byForge(formatTokens(u.forge.tokens), fresh ? Math.round((u.forge.tokens / fresh) * 100) : null)}</p>}
      </section>
    </div>
  );
}

/**
 * What FORGE itself had Claude do (commit messages, titles, phone, messages it sent into sessions ...),
 * one bar per purpose by new tokens, with calls and time.
 */
function ForgeCard({ u }: { u: DailyReportUsage }) {
  const c = t.report.charts;
  const f = u.forge;
  const fresh = u.inputTokens + u.outputTokens + u.cacheWriteTokens;
  const max = Math.max(1, ...f.parts.map((p) => p.tokens));
  const share = fresh ? Math.round((f.tokens / fresh) * 100) : 0;
  return (
    <ChartCard
      title={c.forge.title}
      sub={c.forge.sub(formatTokens(f.tokens), share, c.calls(f.calls), formatDuration(f.workMs))}
      rows={f.parts.map((p) => [forgeUsageLabel(p.purpose), c.forge.row(formatTokens(p.tokens), c.calls(p.calls), formatDuration(p.workMs))])}
    >
      <ul className="flex flex-col gap-2.5">
        {f.parts.map((p) => (
          <li key={p.purpose} className="min-w-0">
            <div className="mb-1 flex items-baseline gap-2 text-small">
              <span className="min-w-0 flex-1 truncate text-fg">{forgeUsageLabel(p.purpose)}</span>
              <span className="shrink-0 tabular-nums text-fg">{formatTokens(p.tokens)}</span>
              <span className="w-24 shrink-0 text-right tabular-nums text-subtle">
                {c.calls(p.calls)}
              </span>
            </div>
            <Rod share={p.tokens / max} />
          </li>
        ))}
      </ul>
      {f.cacheReadTokens > 0 && <p className="mt-3 text-caption text-subtle">{c.forge.cacheExtra(formatTokens(f.cacheReadTokens))}</p>}
    </ChartCard>
  );
}

function hourLabel(h: number) {
  return `${String(h).padStart(2, "0")}:00`;
}

/**
 * The charts of the report: working time over the day, the last 14 days and per project. `onPickDay`
 * opens the report of a day from the trend.
 */
export function UsageCharts({ u, date, today, showProjects, onPickDay }: { u: DailyReportUsage; date: string; today: string; showProjects: boolean; onPickDay: (date: string) => void }) {
  const [trendKind, setTrendKind] = useState<"time" | "tokens">("time");
  const busyHours = u.hours.filter((h) => h.workMs > 0);
  const peak = busyHours.reduce<(typeof u.hours)[number] | null>((a, h) => (!a || h.workMs > a.workMs ? h : a), null);
  const projects = showProjects ? u.projects : [];
  const maxProject = Math.max(1, ...projects.map((p) => p.workMs));
  const cards = 1 + (projects.length > 1 ? 1 : 0) + (u.forge.calls > 0 ? 1 : 0);
  const avg = u.days.slice(0, -1).filter((d) => d.workMs > 0);
  const avgMs = avg.length ? avg.reduce((n, d) => n + d.workMs, 0) / avg.length : 0;
  const avgTokens = avg.length ? avg.reduce((n, d) => n + d.tokens, 0) / avg.length : 0;
  const picked = u.days.findIndex((d) => d.date === date);
  const c = t.report.charts;
  const hourRange = (hour: number) => c.day.range(hourLabel(hour), hourLabel((hour + 1) % 24));

  return (
    <div className="flex flex-col gap-3">
      <ChartCard
        title={c.day.title}
        sub={peak ? c.day.subPeak(hourLabel(peak.hour), hourLabel((peak.hour + 1) % 24), formatDuration(peak.workMs)) : c.day.sub}
        rows={u.hours.map((h) => [hourRange(h.hour), c.day.row(formatDuration(h.workMs), h.turns, formatTokens(h.tokens))])}
      >
        {peak ? (
          <Columns
            kind="duration"
            columns={u.hours.map((h) => ({
              key: String(h.hour),
              value: h.workMs,
              tip: [formatDuration(h.workMs), `${hourRange(h.hour)} · ${t.report.turns(h.turns)} · ${c.newTokens(formatTokens(h.tokens))}`],
              axis: h.hour % 3 === 0 ? String(h.hour).padStart(2, "0") : null,
            }))}
          />
        ) : (
          <p className="grid place-items-center text-body text-subtle" style={{ height: PLOT_H }}>
            {c.day.empty}
          </p>
        )}
      </ChartCard>
      <div className={cn("stagger grid gap-3", cards > 1 && "@4xl/page:grid-cols-2")}>
        <ChartCard
          // Three cards: the wide one first, no hole beside the last.
          className={cards === 3 ? "@4xl/page:col-span-2" : undefined}
          title={c.trend.title}
          sub={avgMs ? c.trend.subAverage(trendKind === "time" ? formatDuration(avgMs) : c.newTokens(formatTokens(avgTokens))) : c.trend.sub}
          rows={u.days.map((d) => [dayLabel(d.date, today), `${formatDuration(d.workMs)}, ${c.newTokens(formatTokens(d.tokens))}`])}
          actions={
            <div className="flex items-center gap-0.5" role="group" aria-label={c.trend.measure}>
              {(
                [
                  ["time", c.trend.time],
                  ["tokens", c.trend.tokens],
                ] as const
              ).map(([k, label]) => (
                <Button key={k} size="sm" variant="ghost" aria-pressed={trendKind === k} className={cn(trendKind === k && [ACTIVE_NAV, "hover:bg-transparent"])} onClick={() => setTrendKind(k)}>
                  {label}
                </Button>
              ))}
            </div>
          }
        >
          <Columns
            kind={trendKind === "time" ? "duration" : "count"}
            emphasize
            onSelect={onPickDay}
            columns={u.days.map((d, i) => {
              const value = trendKind === "time" ? d.workMs : d.tokens;
              return {
                key: d.date,
                value,
                emphasis: d.date === date,
                tip: [trendKind === "time" ? formatDuration(value) : c.newTokens(formatTokens(value)), dayLabel(d.date, today)],
                // The chosen day is named; a label right beside it would run into it.
                axis: d.date === date || (i % 3 === 0 && Math.abs(i - picked) > 1) ? shortDay(d.date) : null,
              };
            })}
          />
        </ChartCard>
        {projects.length > 1 && (
          <ChartCard title={c.byProject.title} sub={c.byProject.sub} rows={projects.map((p) => [p.name, `${formatDuration(p.workMs)}, ${c.newTokens(formatTokens(p.tokens))}`])}>
            <ul className="flex flex-col gap-2.5">
              {projects.slice(0, 6).map((p) => (
                <li key={p.rootId} className="min-w-0">
                  <div className="mb-1 flex items-baseline gap-2 text-small">
                    <span className="min-w-0 flex-1 truncate text-fg">{p.name}</span>
                    <span className="shrink-0 tabular-nums text-fg">{formatDuration(p.workMs)}</span>
                    <span className="w-24 shrink-0 text-right tabular-nums text-subtle">{c.byProject.newShort(formatTokens(p.tokens))}</span>
                  </div>
                  <Rod share={p.workMs / maxProject} />
                </li>
              ))}
              {projects.length > 6 && <li className="text-caption text-subtle">{c.byProject.more(projects.length - 6)}</li>}
            </ul>
          </ChartCard>
        )}
        {u.forge.calls > 0 && <ForgeCard u={u} />}
      </div>
    </div>
  );
}

/** Placeholder in the shape of the statistics: two headline cards and the day chart. */
export function UsageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 @4xl/page:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {[0, 1].map((i) => (
          <div key={i} className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-5">
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="h-10 w-40" />
            <div className="mt-2 grid grid-cols-3 gap-3">
              {[0, 1, 2].map((k) => (
                <div key={k} className="flex flex-col gap-1.5">
                  <Skeleton className="h-2.5 w-14" />
                  <Skeleton className="h-4 w-16" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-border bg-surface p-5">
        <Skeleton className="mb-3 h-3 w-28" />
        <div className="flex items-end gap-[2px] pl-14" style={{ height: PLOT_H }}>
          {Array.from({ length: 24 }, (_, i) => (
            <div key={i} className="flex flex-1 justify-center">
              <Skeleton className="w-[72%] max-w-6 rounded-none" style={{ height: `${10 + ((i * 37) % 70)}%` }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
