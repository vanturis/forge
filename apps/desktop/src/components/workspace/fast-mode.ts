import type { Session } from "@forge/protocol";
import { t } from "@/i18n";

/** Why Claude Code keeps Fast Mode off, in words; null while it runs or nobody asked for it. */
export function fastModeHeld(session: Pick<Session, "fastMode" | "fast">): string | null {
  const c = t.chat.composer;
  if (!session.fastMode || !session.fast || session.fast.state === "on") return null;
  if (session.fast.state === "cooldown") return c.fastCooldown;
  return session.fast.reason ? (c.fastReasons[session.fast.reason] ?? c.fastReasonUnknown) : c.fastReasonUnknown;
}
