"use client";

import { useEffect, useState } from "react";
import type { Online, Totals } from "@/lib/db";
import { LiveDot } from "./blocks";
import { Overview, StatsCharts } from "./charts";
import { useI18n } from "./locale";

/** The online count is cheap and changes often; the totals are cached for five minutes on the server anyway. */
const ONLINE_EVERY_MS = 30_000;
const TOTALS_EVERY_MS = 5 * 60_000;

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Keeps the numbers current while the tab is visible: the online count every 30 seconds, the rest every 5 minutes. */
function useLiveTotals(initial: Totals): Totals {
  const [totals, setTotals] = useState(initial);
  useEffect(() => {
    let lastTotals = Date.now();
    const refresh = async () => {
      if (document.hidden) return;
      const due = Date.now() - lastTotals >= TOTALS_EVERY_MS;
      const [t, live] = await Promise.all([due ? getJson<Totals>("/api/v1/totals") : null, getJson<Online>("/api/v1/live")]);
      if (t) lastTotals = Date.now();
      // The online count of the totals can be five minutes old; the live one wins.
      setTotals((old) => {
        const next = t ?? old;
        return live ? { ...next, onlineInstalls: live.onlineInstalls } : next;
      });
    };
    // The page may come from the five-minute cache: fetch the online count right away.
    void refresh();
    const timer = setInterval(() => void refresh(), ONLINE_EVERY_MS);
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
  return totals;
}

export function LiveStats({ initial }: { initial: Totals }) {
  const totals = useLiveTotals(initial);
  const { t, f } = useI18n();
  const online = totals.onlineInstalls > 0;
  return (
    <>
      <p className="stats-live" title={t.stats.updated(f.dateTime(totals.updatedAt))}>
        <LiveDot on={online} />
        {t.stats.online(f.count(totals.onlineInstalls))}
      </p>
      <Overview totals={totals} />
      <StatsCharts totals={totals} />
    </>
  );
}
