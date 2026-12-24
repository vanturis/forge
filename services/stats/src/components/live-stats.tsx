"use client";

import { useEffect, useState } from "react";
import type { Live, Totals } from "@/lib/db";
import { LiveDot } from "./blocks";
import { Overview, StatsCharts } from "./charts";
import { useI18n } from "./locale";
import { AnimatedNumber } from "./motion";

/** The main figures and who is online; everything below them follows every minute. */
export const LIVE_EVERY_MS = 10_000;
const TOTALS_EVERY_MS = 60_000;

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Keeps the numbers current while the tab is visible: the main figures every 10 seconds, the charts every minute. */
function useLiveTotals(initial: Totals): { totals: Totals; tokensPerMinute: number } {
  const [totals, setTotals] = useState(initial);
  const [tokensPerMinute, setTokensPerMinute] = useState(0);
  useEffect(() => {
    let lastTotals = Date.now();
    const refresh = async () => {
      if (document.hidden) return;
      const due = Date.now() - lastTotals >= TOTALS_EVERY_MS;
      const [t, live] = await Promise.all([due ? getJson<Totals>("/api/v1/totals") : null, getJson<Live>("/api/v1/live")]);
      if (t) lastTotals = Date.now();
      if (live) setTokensPerMinute(live.tokensPerMinute);
      // The sums of the totals can be a minute old; the live ones win.
      setTotals((old) => {
        const next = t ?? old;
        return live ? { ...next, onlineInstalls: live.onlineInstalls, counters: live.counters } : next;
      });
    };
    // The page may come from the cache: look right away.
    void refresh();
    const timer = setInterval(() => void refresh(), LIVE_EVERY_MS);
    // Back in the tab: catch up at once instead of waiting for the next tick.
    const onVisible = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return { totals, tokensPerMinute };
}

export function LiveStats({ initial }: { initial: Totals }) {
  const { totals, tokensPerMinute } = useLiveTotals(initial);
  const { t, f } = useI18n();
  const online = totals.onlineInstalls > 0;
  return (
    <>
      <Overview totals={totals}>
      <p className="stats-live" title={t.stats.updated(f.dateTime(totals.updatedAt))}>
        <LiveDot on={online} />
        {t.stats.online(f.count(totals.onlineInstalls))}
        {tokensPerMinute > 0 && (
          <span className="stats-speed">
            <strong>
              <AnimatedNumber value={tokensPerMinute} format={f.count} />
            </strong>{" "}
            {t.stats.perMinute}
          </span>
        )}
      </p>
      </Overview>
      <StatsCharts totals={totals} />
    </>
  );
}
