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
 * phone). In the head of the card, where the plan stands otherwise: beside the share of the week it read as part of
 * that number. Only there while tokens flow.
 */
export function TokenRate({ agent, plan }: { agent: AgentId; plan: string }) {
  const perSecond = useTokenRate((s) => s.perSecond[agent] ?? 0);
  const shown = useTokensFlowing(perSecond);
  return (
    // Both lie in one cell, so the head keeps its place when one gives way to the other.
    <span className="grid max-w-[60%] shrink-0 items-center justify-items-end text-small [&>*]:col-start-1 [&>*]:row-start-1">
      <span className={cn("max-w-full truncate text-subtle transition-opacity duration-300", shown && "opacity-0")} aria-hidden={shown}>
        {plan}
      </span>
      <span
        className={cn("inline-flex items-center gap-1 whitespace-nowrap font-medium tabular-nums text-accent transition-opacity duration-300", !shown && "pointer-events-none opacity-0")}
        title={t.layout.tokenRate.title(AGENT_NAMES[agent])}
        aria-hidden={!shown}
      >
        <Zap className="h-3 w-3" />
        {t.layout.tokenRate.perSecond(perSecond.toLocaleString(locale))}
      </span>
    </span>
  );
}
