import { useState } from "react";
import { Zap, ZapOff } from "lucide-react";
import { hasFastMode, type AgentId, type Session } from "@forge/protocol";
import type { MenuItem } from "@/components/ui/dropdown";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { fastModeHeld } from "./fast-mode";

const c = t.chat.composer;
/** What it costs: money beyond the plan, or more of the plan. */
const CREDITS = { on: c.fastOn, cost: c.fastCost, confirm: c.fastConfirmText };
const WORDS: Record<AgentId, typeof CREDITS> = { claude: CREDITS, codex: c.fastInPlan, antigravity: c.fastInPlan };

export interface FastModeState {
  on: boolean;
  /** asked for, but the program does not run it right now */
  held: boolean;
  /** the state or the cost, in one line */
  note: string;
  disabled: boolean;
  toggle: () => void;
  /** the question before switching on */
  asking: boolean;
  setAsking: (open: boolean) => void;
  confirm: { text: string; run: () => Promise<void> };
}

/** Fast Mode of a session for the model menu and the effort's context menu; null where the program has none. */
export function useFastMode(agent: AgentId, session: Session | null, supported: boolean, onFast: (on: boolean) => Promise<void>): FastModeState | null {
  const [asking, setAsking] = useState(false);
  if (!hasFastMode(agent)) return null;
  const words = WORDS[agent];
  const on = session?.fastMode === true;
  const why = session ? fastModeHeld(session) : null;
  const cooldown = on && session?.fast?.state === "cooldown";
  return {
    on,
    held: why !== null,
    note: on ? (cooldown ? c.fastCooldown : why ? c.fastHeld(why) : words.on) : !session ? c.fastNoSession : supported ? words.cost : c.fastNoModel,
    disabled: !on && (!session || !supported),
    toggle: () => (on ? void onFast(false) : setAsking(true)),
    asking,
    setAsking,
    confirm: { text: words.confirm, run: () => onFast(true) },
  };
}

export const fastModeItem = (fast: FastModeState): MenuItem => ({
  label: fast.on ? t.layout.actions.fastOff : t.layout.actions.fastOn,
  icon: fast.on ? <ZapOff className="h-3.5 w-3.5" /> : <Zap className="h-3.5 w-3.5" />,
  disabled: fast.disabled,
  onSelect: fast.toggle,
});

export function FastModeRow({ fast }: { fast: FastModeState }) {
  return (
    <div className="flex items-center gap-2.5 px-1">
      <Zap aria-hidden className={cn("h-4 w-4 shrink-0", !fast.on ? "text-muted" : fast.held ? "text-warning" : "text-accent")} />
      <div className="min-w-0 flex-1">
        <div className="text-body font-medium text-fg">{c.fast}</div>
        <div className={cn("text-caption", fast.held ? "text-warning" : "text-subtle")}>{fast.note}</div>
      </div>
      <Switch label={c.fast} checked={fast.on} disabled={fast.disabled} onChange={fast.toggle} />
    </div>
  );
}

/** Outside the model menu, which closes as soon as the question opens. */
export function FastModeDialog({ fast }: { fast: FastModeState }) {
  return <ConfirmDialog open={fast.asking} onOpenChange={fast.setAsking} title={c.fastConfirmTitle} description={fast.confirm.text} confirmLabel={c.fastConfirm} onConfirm={fast.confirm.run} />;
}
