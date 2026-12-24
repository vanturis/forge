import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Check, CircleHelp, RotateCw, SkipForward } from "lucide-react";
import { AGENT_NAMES, type StartUpdate, type StartUpdateItem } from "@forge/protocol";
import { call, keys, useStartUpdate } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { Logo } from "@/components/layout/Logo";
import { ProviderTile } from "@/components/providers/ProviderLogo";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

const tu = t.app.startUpdate;

/** The result stays this long, so it can be read; longer when there is something new in it. */
const READ_MS = 900;
const READ_NEWS_MS = 2_000;

/**
 * Keeps the app closed while FORGE updates the AI programs at its start, and shows what comes of each. The app
 * is not mounted below a cover but left out: shortcuts, dialogs and the queries of the views would reach past a
 * cover. The sidecar holds session starts back on its own; this only shows it.
 */
export function StartUpdateGate({ starting, children }: { starting: ReactNode; children: ReactNode }) {
  const query = useStartUpdate();
  // "Go on without the update" must open the app even when the sidecar does not answer.
  const [released, setReleased] = useState(false);
  const seen = useRef(false);
  const s = query.data;
  const open = s?.phase === "running" || s?.phase === "failed";
  if (open) seen.current = true;
  const news = !!s?.items.some((i) => i.phase !== "current" && i.phase !== "skipped");
  const ended = s?.phase === "done" && seen.current;
  // Skipped by hand: nobody wants to read on.
  const wait = s?.items.some((i) => i.phase === "skipped") ? 0 : news ? READ_NEWS_MS : READ_MS;

  useEffect(() => {
    if (!ended) return;
    const timer = setTimeout(() => setReleased(true), wait);
    return () => clearTimeout(timer);
  }, [ended, wait]);

  if (released || query.isError) return children;
  if (!s) return starting;
  return open || (ended && wait > 0) ? <StartUpdateScreen state={s} onRelease={() => setReleased(true)} /> : children;
}

function StartUpdateScreen({ state, onRelease }: { state: StartUpdate; onRelease: () => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<"retry" | "skip" | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const failed = state.phase === "failed";
  const good = state.items.every((i) => i.phase === "current" || i.phase === "updated");

  const resolve = async (action: "retry" | "skip") => {
    setBusy(action);
    setRetryError(null);
    try {
      qc.setQueryData(keys.startUpdate, await call("startUpdate.resolve", { action }));
    } catch (e) {
      if (action === "skip") onRelease();
      else setRetryError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 p-6">
      <Logo height={53} />
      <div className="flex w-full max-w-md flex-col rounded-2xl border border-border bg-surface shadow-sm" role={failed ? "alert" : "status"}>
        <div className="px-5 pb-1 pt-4 text-ui font-semibold">{failed ? tu.failed : state.phase === "running" ? tu.running : good ? tu.allCurrent : tu.done}</div>
        <ul className="divide-y divide-border px-5">
          {state.items.map((i) => (
            <Row key={i.agent} item={i} />
          ))}
        </ul>
        <div className="flex min-h-12 flex-col justify-center gap-2.5 border-t border-border px-5 py-3 text-small text-subtle">
          {failed ? (
            <>
              <p>{retryError ?? tu.settingHint}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" loading={busy === "retry"} disabled={busy !== null} onClick={() => void resolve("retry")}>
                  <RotateCw className="h-3.5 w-3.5" /> {tu.retry}
                </Button>
                <Button variant="outline" loading={busy === "skip"} disabled={busy !== null} onClick={() => void resolve("skip")}>
                  {tu.skip}
                </Button>
              </div>
            </>
          ) : (
            <>
              <p>{state.phase !== "running" ? tu.opening : state.skippable ? tu.slow : tu.hint}</p>
              {state.skippable && (
                <Button variant="outline" className="self-start" loading={busy === "skip"} disabled={busy !== null} onClick={() => void resolve("skip")}>
                  {tu.skip}
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const TONE: Partial<Record<StartUpdateItem["phase"], string>> = { current: "text-success", updated: "text-success", failed: "text-warning" };

function Mark({ phase }: { phase: StartUpdateItem["phase"] }) {
  const icon = "h-3.5 w-3.5 shrink-0";
  switch (phase) {
    case "checking":
    case "updating":
      return <Spinner className={cn(icon, "text-accent")} />;
    case "current":
    case "updated":
      return <Check className={icon} aria-hidden />;
    case "failed":
      return <AlertTriangle className={icon} aria-hidden />;
    case "unknown":
      return <CircleHelp className={icon} aria-hidden />;
    case "skipped":
      return <SkipForward className={icon} aria-hidden />;
  }
}

/** Both lines are always there: a row must not jump when its program is done or the updater prints something. */
function Row({ item: i }: { item: StartUpdateItem }) {
  const from = i.phase === "updated" ? i.previous : i.phase === "updating" ? i.installed : null;
  const to = i.phase === "updated" ? i.installed : i.latest;
  const note = i.phase === "failed" ? (i.message ?? tu.unknownReason) : i.phase === "unknown" ? i.message : i.phase === "updating" ? i.line : null;
  return (
    <li className="flex items-center gap-3 py-2.5" data-agent={i.agent} data-phase={i.phase}>
      <ProviderTile id={i.agent} working={i.phase === "updating"} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="truncate text-body font-medium">{AGENT_NAMES[i.agent]}</span>
          <span className="flex min-w-0 items-center gap-1 font-mono text-caption text-muted" aria-label={from && to ? tu.versions(from, to) : undefined}>
            {from && to ? (
              <>
                {from} <ArrowRight className="h-3 w-3 shrink-0 text-subtle" aria-hidden /> <span className="text-fg">{to}</span>
              </>
            ) : (
              i.installed
            )}
          </span>
        </div>
        <div className={cn("text-caption text-subtle", i.phase === "failed" ? "break-words" : "h-4 truncate")} title={note ?? undefined}>
          {note ?? tu.note[i.phase]}
        </div>
      </div>
      <span className={cn("flex shrink-0 items-center gap-1.5 text-small text-muted", TONE[i.phase])}>
        <Mark phase={i.phase} /> {tu.phase[i.phase]}
      </span>
    </li>
  );
}
