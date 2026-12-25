import { useState } from "react";
import * as M from "@radix-ui/react-dropdown-menu";
import { Check, ChevronsRight } from "lucide-react";
import type { AgentId, Session } from "@forge/protocol";
import { cn } from "@/lib/utils";
import { contextItems } from "@/lib/context-menu";
import { MENU_CONTENT_CLASS } from "@/components/ui/dropdown";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cardKey, useCardState } from "@/stores/card-state";
import { t } from "@/i18n";
import { fastModeHeld } from "./fast-mode";

/** One effort step below `effort`; null at the lowest and when the level in use is unknown. */
export function lowerEffort(effort: string | null, levels: readonly string[]): string | null {
  const at = effort === null ? -1 : levels.indexOf(effort);
  return at > 0 ? levels[at - 1]! : null;
}

type Speed = "1" | "1.5" | "2";
/** The effort the 1.5x step replaced, to come back to it. */
interface Lowered {
  from: string | null;
  to: string;
}

/**
 * How fast the answers come: normal, one effort step less, or Fast Mode. Fast Mode costs money beyond the
 * plan (Claude) or uses up more of it (Codex), so it asks first; the other steps do not.
 */
export function SpeedMenu({
  id,
  agent,
  session,
  effort,
  levels,
  fastSupported,
  working,
  onEffort,
  onFast,
}: {
  /** the composer it belongs to, to remember the replaced effort */
  id: string;
  agent: AgentId;
  session: Session | null;
  effort: string | null;
  /** empty: the model has no effort */
  levels: readonly string[];
  fastSupported: boolean;
  /** the effort stays as it is while the session works; Fast Mode can change */
  working: boolean;
  onEffort: (level: string | null) => Promise<void>;
  onFast: (on: boolean) => Promise<void>;
}) {
  const c = t.chat.composer;
  const [asking, setAsking] = useState(false);
  const [lowered, setLowered] = useCardState<Lowered | null>(cardKey(session?.id ?? id, "composer", "lowered"), null);
  const fast = session?.fastMode === true;
  const isLowered = lowered !== null && lowered.to === effort;
  const speed: Speed = fast ? "2" : isLowered ? "1.5" : "1";
  const base = isLowered ? lowered.from : effort;
  // Without a choice Claude Code thinks with "high"; the default of the others is not known.
  const lower = lowerEffort(base ?? (agent === "claude" ? "high" : null), levels);
  const words = agent === "claude" ? { on: c.fastOn, cost: c.speedFast, confirm: c.fastConfirmText } : { on: c.fastInPlan.on, cost: c.speedFastInPlan, confirm: c.fastInPlan.confirm };
  const held = session ? fastModeHeld(session) : null;
  const cooldown = fast && session?.fast?.state === "cooldown";
  const canFast = !!session && (fastSupported || fast);

  const restore = async () => {
    if (!isLowered) return;
    setLowered(null);
    await onEffort(lowered.from);
  };
  const choose = async (next: Speed) => {
    if (next === speed) return;
    if (next === "2") return setAsking(true);
    if (fast) await onFast(false);
    if (next === "1") return restore();
    if (!lower || isLowered) return;
    setLowered({ from: base, to: lower });
    await onEffort(lower);
  };
  const steps: Array<{ speed: Speed; text: string; disabled: boolean }> = [
    { speed: "1", text: c.speedNormal, disabled: working && isLowered },
    { speed: "1.5", text: c.speedLess, disabled: !lower || (working && !isLowered) },
    { speed: "2", text: canFast ? words.cost : session ? c.speedFastNoModel : c.speedFastNoSession, disabled: !canFast },
  ];
  const tip = !fast ? c.speed : cooldown ? c.fastCooldown : held ? c.fastHeld(held) : words.on;
  return (
    <>
      <M.Root>
        <M.Trigger asChild>
          <button
            type="button"
            title={tip}
            aria-label={`${c.speed}: ${speed}×`}
            onContextMenu={contextItems(() => steps.filter((s) => !s.disabled).map((s) => ({ label: `${s.speed}× ${s.text}`, icon: s.speed === speed ? <Check className="h-3.5 w-3.5" /> : <ChevronsRight className="h-3.5 w-3.5" />, onSelect: () => void choose(s.speed) })))}
            className={cn(
              "flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-small font-medium tabular-nums transition-colors hover:bg-surface-3 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent data-[state=open]:bg-surface-3",
              fast && held && !cooldown ? "text-warning" : speed === "1" ? "text-muted" : "text-accent",
            )}
          >
            <ChevronsRight aria-hidden className="h-3.5 w-3.5" />
            {speed}×
          </button>
        </M.Trigger>
        <M.Portal>
          <M.Content align="end" sideOffset={6} className={MENU_CONTENT_CLASS}>
            <M.RadioGroup value={speed}>
              {steps.map((s) => (
                <M.RadioItem
                  key={s.speed}
                  value={s.speed}
                  disabled={s.disabled}
                  onSelect={() => void choose(s.speed)}
                  className="flex min-h-9 cursor-default select-none items-center gap-2.5 rounded-md px-2.5 py-1.5 text-body outline-none data-[disabled]:opacity-40 data-[highlighted]:bg-surface-3"
                >
                  <ChevronsRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted" />
                  <span className="w-8 shrink-0 font-semibold tabular-nums text-fg">{s.speed}×</span>
                  <span className="min-w-0 flex-1 text-small text-muted">{s.text}</span>
                  <M.ItemIndicator>
                    <Check className="h-3.5 w-3.5 text-accent" />
                  </M.ItemIndicator>
                </M.RadioItem>
              ))}
            </M.RadioGroup>
          </M.Content>
        </M.Portal>
      </M.Root>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={c.fastConfirmTitle}
        description={words.confirm}
        confirmLabel={c.fastConfirm}
        onConfirm={async () => {
          if (!working) await restore();
          await onFast(true);
        }}
      />
    </>
  );
}
