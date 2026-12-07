import { useState } from "react";
import { Zap, ZapOff } from "lucide-react";
import type { Session } from "@forge/protocol";
import { cn } from "@/lib/utils";
import { contextItems } from "@/lib/context-menu";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { t } from "@/i18n";

/** Why Claude Code keeps Fast Mode off, in words; null while it runs or nobody asked for it. */
export function fastModeHeld(session: Pick<Session, "fastMode" | "fast">): string | null {
  const c = t.chat.composer;
  if (!session.fastMode || !session.fast || session.fast.state === "on") return null;
  if (session.fast.state === "cooldown") return c.fastCooldown;
  return session.fast.reason ? (c.fastReasons[session.fast.reason] ?? c.fastReasonUnknown) : c.fastReasonUnknown;
}

/**
 * Fast Mode of a session. Switching it on costs money beyond the plan (usage credits), so that
 * asks first; switching it off does not.
 */
export function FastModeButton({ session, disabled, onChange }: { session: Session; disabled?: boolean; onChange: (on: boolean) => Promise<void> }) {
  const c = t.chat.composer;
  const [asking, setAsking] = useState(false);
  const on = session.fastMode === true;
  const held = fastModeHeld(session);
  const cooldown = on && session.fast?.state === "cooldown";
  const tip = !on ? c.fastOff : cooldown ? c.fastCooldown : held ? c.fastHeld(held) : c.fastOn;
  const toggle = () => (on ? void onChange(false) : setAsking(true));
  return (
    <>
      <Tooltip content={tip}>
        <Button
          size="sm"
          variant={on ? "secondary" : "outline"}
          onClick={toggle}
          onContextMenu={contextItems(() => [{ label: on ? c.fastTurnOff : c.fastTurnOn, icon: on ? <ZapOff className="h-3.5 w-3.5" /> : <Zap className="h-3.5 w-3.5" />, onSelect: toggle }])}
          aria-pressed={on}
          aria-label={c.fast}
          disabled={disabled}
          className={cn("h-8 shrink-0 px-2.5 @2xl/composer:px-3", on && (held && !cooldown ? "border-warning/50 text-warning" : "border-accent/40 text-accent"))}
        >
          <Zap className={cn("h-3.5 w-3.5", on && !held && "fill-current")} />
          <span className="hidden @4xl/composer:inline">{c.fast}</span>
        </Button>
      </Tooltip>
      <ConfirmDialog open={asking} onOpenChange={setAsking} title={c.fastConfirmTitle} description={c.fastConfirmText} confirmLabel={c.fastConfirm} onConfirm={() => onChange(true)} />
    </>
  );
}
