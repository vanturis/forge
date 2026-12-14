import type { SessionStatus } from "@forge/protocol";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { locale, t } from "@/i18n";

const MAP: Record<SessionStatus, { label: string; tone: "neutral" | "accent" | "success" | "warning" | "danger" }> = {
  starting: { label: t.chat.status.starting, tone: "accent" },
  running: { label: t.chat.status.running, tone: "accent" },
  idle: { label: t.chat.status.idle, tone: "success" },
  waiting_approval: { label: t.chat.status.waitingApproval, tone: "warning" },
  stopping: { label: t.chat.status.stopping, tone: "warning" },
  stopped: { label: t.chat.status.stopped, tone: "neutral" },
  error: { label: t.chat.status.error, tone: "danger" },
  interrupted: { label: t.chat.status.interrupted, tone: "neutral" },
};

/** An idle session without a live process can still be resumed but isn't "ready" right now. */
const paused = (status: SessionStatus, live?: boolean) => status === "idle" && live === false;

/** A session that stopped at the usage limit and continues on its own once it resets. */
const waitingForLimit = (status: SessionStatus, autoContinueAt?: string | null): autoContinueAt is string =>
  !!autoContinueAt && status !== "running" && status !== "starting" && status !== "waiting_approval";

export function sessionStatusLabel(status: SessionStatus, live?: boolean, autoContinueAt?: string | null): string {
  if (waitingForLimit(status, autoContinueAt)) {
    return t.chat.status.continuesAt(new Date(autoContinueAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }));
  }
  return paused(status, live) ? t.chat.status.paused : MAP[status].label;
}

function statusTone(status: SessionStatus, live?: boolean, autoContinueAt?: string | null) {
  return waitingForLimit(status, autoContinueAt) ? "warning" : paused(status, live) ? "neutral" : MAP[status].tone;
}

const DOT: Record<ReturnType<typeof statusTone>, string> = { neutral: "bg-subtle", accent: "bg-accent", success: "bg-success", warning: "bg-warning", danger: "bg-danger" };

/**
 * The status as a dot and a word, for the meta line of a list row: a badge in front of the title would
 * push every title to a different start depending on the length of the word.
 */
export function SessionStatusText({ status, live, autoContinueAt }: { status: SessionStatus; live?: boolean; autoContinueAt?: string | null }) {
  const working = status === "running" || status === "starting";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT[statusTone(status, live, autoContinueAt)], working && "animate-soft-pulse")} />
      <span data-status-label>{sessionStatusLabel(status, live, autoContinueAt)}</span>
    </span>
  );
}

export function SessionStatusBadge({ status, live, autoContinueAt }: { status: SessionStatus; live?: boolean; autoContinueAt?: string | null }) {
  const label = sessionStatusLabel(status, live, autoContinueAt);
  return (
    <Badge tone={statusTone(status, live, autoContinueAt)}>
      {(status === "running" || status === "starting") && <span className="animate-soft-pulse h-1.5 w-1.5 rounded-full bg-accent" />}
      {label}
    </Badge>
  );
}
