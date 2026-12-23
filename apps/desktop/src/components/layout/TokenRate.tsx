import { useEffect, useState } from "react";
import { Zap } from "lucide-react";
import { AGENT_NAMES, type AgentId } from "@forge/protocol";
import { cn } from "@/lib/utils";
import { useTokenRate } from "@/stores/token-rate";
import { locale, t } from "@/i18n";

/** A pause between two answers stays on screen; only a longer quiet hides the output. */
const HIDE_AFTER_MS = 2000;

/** Whether tokens flow now or did less than HIDE_AFTER_MS ago. */
export function useTokensFlowing(perSecond: number): boolean {
  const [shown, setShown] = useState(perSecond > 0);
  useEffect(() => {
    if (perSecond > 0) {
      setShown(true);
      return;
    }
    const timer = setTimeout(() => setShown(false), HIDE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [perSecond]);
  return shown;
}

/**
 * Output tokens per second of everything FORGE runs with one provider (sessions, subagents, agents,
 * phone) as a small chip under the usage. Only there while tokens flow; fades in and out.
 */
export function TokenRateChip({ agent }: { agent: AgentId }) {
  const perSecond = useTokenRate((s) => s.perSecond[agent] ?? 0);
  const shown = useTokensFlowing(perSecond);
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-full bg-accent/12 px-1.5 text-caption font-medium tabular-nums text-accent transition-[opacity,transform] duration-300 ease-snappy",
        shown ? "translate-x-0 opacity-100" : "pointer-events-none translate-x-1 opacity-0",
      )}
      title={t.layout.tokenRate.title(AGENT_NAMES[agent])}
      aria-hidden={!shown}
    >
      <Zap className="h-3 w-3" />
      {t.layout.tokenRate.rateShort(perSecond.toLocaleString(locale))}
    </span>
  );
}
