import { TriangleAlert } from "lucide-react";
import type { Totals } from "@/lib/db";
import type { Locale } from "@/lib/i18n";
import { i18n } from "@/lib/messages";
import { Skeleton } from "./blocks";
import { StatsSkeleton } from "./charts";
import { PageHead } from "./landing/room";
import { RisingWords } from "./landing/scroll";
import { LiveStats } from "./live-stats";

export type PageState = { kind: "loading" } | { kind: "error" } | { kind: "ok"; totals: Totals };

const PRIVACY = ["off", "anonymous", "notCollected", "delete"] as const;

/** Live stats: the main figures with their history, four groups of panels and what is collected. */
export function StatsPage({ state, locale }: { state: PageState; locale: Locale }) {
  const { t } = i18n(locale);
  const s = t.stats;
  return (
    <main className="stats">
      <PageHead room="gauges">
        <h1>
          <RisingWords text={`${s.title} ${s.titleAccent}`} />
        </h1>
        <p className="rise" style={{ animationDelay: "260ms" }}>
          {s.lead}
        </p>
      </PageHead>
      <section className="container stats-body" aria-busy={state.kind === "loading" || undefined}>
        {state.kind === "error" ? (
          <div className="error-banner" role="alert">
            <TriangleAlert aria-hidden />
            <div>
              <div className="error-title">{t.unavailable.title}</div>
              <div>{t.unavailable.text}</div>
            </div>
          </div>
        ) : state.kind === "ok" ? (
          <LiveStats initial={state.totals} />
        ) : (
          <>
            <StatsSkeleton
              live={
                <p className="stats-live">
                  <Skeleton width="7rem" />
                </p>
              }
            />
          </>
        )}
      </section>

      <section className="container stats-privacy" aria-labelledby="privacy-title">
        <header>
          <h2 id="privacy-title">{s.privacy.title}</h2>
          <p>{s.privacy.text}</p>
        </header>
        <dl>
          {PRIVACY.map((key) => (
            <div key={key}>
              <dt>{s.privacy.items[key].title}</dt>
              <dd>{s.privacy.items[key].text}</dd>
            </div>
          ))}
        </dl>
        <p className="footnote">{s.footnote}</p>
      </section>
    </main>
  );
}
