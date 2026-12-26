import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight, CircleSlash, Hand, Square, TriangleAlert, Wand2 } from "lucide-react";
import type { ProviderRun, SessionEventBody } from "@forge/protocol";
import { ImageForge } from "@/components/providers/ImageForge";
import { imageReference, ProviderImage } from "@/components/providers/provider-image";
import { PROVIDER_TONE } from "@/components/providers/provider-tone";
import { ProviderTile } from "@/components/providers/ProviderLogo";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
import { Spinner } from "@/components/ui/misc";
import { SkeletonRegion } from "@/components/ui/skeleton";
import { call, keys } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { cn, formatDuration } from "@/lib/utils";
import { cardKey, useCardState } from "@/stores/card-state";
import { draftKey } from "@/stores/drafts";
import { useImageDialog } from "@/stores/image-dialog";
import { toast } from "@/stores/toast";
import { useUi } from "@/stores/ui";
import { ChatRow } from "./ChatRow";
import { forgeToolName, IN_BACKGROUND, providerOf } from "./forge-tool";
import { Markdown } from "./Markdown";
import { providerTitle, type ProviderCardState } from "./provider-title";
import { ProviderChanges, ProviderFeed, stepSummary } from "./ProviderFeed";
import { t } from "@/i18n";

const tr = t.providers.run;
/** An answer longer than this is cut with "Mehr anzeigen". */
const LONG_ANSWER = 900;

type Kind = ProviderRun["kind"];
type CallState = "waiting" | "denied" | "running" | "ok" | "error" | "unknown";
const KINDS: Record<string, Kind> = { ask_provider: "ask", delegate_task: "task", generate_image: "image" };

function cardState(call: CallState, run: ProviderRun | null, text: string): ProviderCardState {
  if (call === "waiting") return "asked";
  if (call === "denied") return "denied";
  if (run) return run.status;
  if (call === "running" || IN_BACKGROUND.test(text)) return "running";
  return call === "error" ? "failed" : call === "unknown" ? "stopped" : "done";
}

/**
 * A job another provider does for Claude. It speaks with its own mark and in its own
 * color, so it reads as someone else's turn: what it was asked, what it does and says while it works,
 * then its answer, the lines it changed or the image.
 */
export function ProviderCard({
  sessionId,
  use,
  result,
  call: toolCall,
  fallback,
  children,
}: {
  sessionId: string;
  use: Extract<SessionEventBody, { type: "tool.use" }>;
  result: { text: string } | null;
  call: CallState;
  /** the image from Claude's history, once FORGE no longer keeps the job */
  fallback?: ReactNode;
  /** policy block and approval, below the card */
  children?: ReactNode;
}) {
  // New states arrive as provider.run. Before the approval nothing runs, so there is nothing to ask for.
  const q = useQuery({
    queryKey: keys.providerCall(sessionId, use.toolUseId),
    queryFn: () => call("providers.run", { sessionId, toolUseId: use.toolUseId }),
    staleTime: Infinity,
    enabled: toolCall !== "waiting" && toolCall !== "denied",
  });
  const run = q.data ?? null;
  const text = result?.text ?? "";
  const kind = KINDS[forgeToolName(use.name) ?? ""] ?? "ask";
  const provider = run?.provider ?? providerOf(use.input, text);
  const state = cardState(toolCall, run, text);
  const running = state === "running";
  const tone = provider ? PROVIDER_TONE[provider] : null;
  const title = providerTitle(provider, kind, state);
  const task = String(use.input[kind === "image" ? "prompt" : "task"] ?? "").trim();
  // The end of the call without a stored job: what Claude got to read says why.
  const problem = state === "failed" ? (run?.error ?? (text || null)) : null;

  return (
      <ChatRow className="text-body" markerClassName="mt-3">
        <section aria-label={`${title.name} ${title.does}`} data-provider-card={state} className={cn("overflow-hidden rounded-lg border bg-surface shadow-sm", state === "asked" ? "border-warning/50" : state === "failed" ? "border-danger/50" : (tone?.border ?? "border-border"))}>
          <header className={cn("flex min-w-0 items-center gap-3 px-3.5 py-3", state === "asked" ? "bg-warning-soft" : state === "failed" ? "bg-danger-soft" : tone?.head)}>
            {provider && <ProviderTile id={provider} size="md" working={running} />}
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-ui">
                <span className="font-semibold">{title.name}</span>
                <span>{title.does}</span>
              </div>
              {/* The approval below has the whole task. */}
              {state !== "asked" && <Task text={task} id={cardKey(sessionId, use.toolUseId, "task")} />}
            </div>
            <Status run={run} state={state} />
            {running && run && <StopButton runId={run.id} />}
          </header>

          {running && kind !== "image" && (
            <div className="px-3.5 py-3">
              <ProviderFeed steps={run?.steps ?? []} live />
            </div>
          )}
          {running && kind === "image" && <ImagePlaceholder aspect={use.input.aspect} retrying={run?.steps.at(-1)?.kind === "retry"} />}
          {problem && (
            <p className="flex gap-2 px-3.5 py-3 text-danger">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 whitespace-pre-wrap break-words">{problem}</span>
            </p>
          )}

          {!running && run && (
            <div className="divide-y divide-border *:px-3.5 *:py-3 empty:hidden">
              {state === "done" && kind !== "image" && run.answer && <Answer text={run.answer} id={cardKey(sessionId, use.toolUseId, "answer")} />}
              {run.images.length > 0 && <Images run={run} sessionId={sessionId} saved={savedPath(text)} />}
              {run.files.length > 0 && (
                <div>
                  <ProviderChanges run={run} />
                </div>
              )}
              {!!run.shared?.length && (
                <p className="flex items-start gap-2 text-small text-warning">
                  <TriangleAlert aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 break-words">
                    {tr.shared}: <span className="font-mono text-caption">{run.shared.join(", ")}</span>
                  </span>
                </p>
              )}
              {run.denied.length > 0 && (
                <p className="flex items-start gap-2 text-small text-warning">
                  <TriangleAlert aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 break-words">
                    {tr.denied}: <span className="font-mono text-caption">{run.denied.join(", ")}</span>
                  </span>
                </p>
              )}
              {kind !== "image" && run.steps.length > 0 && <History run={run} id={cardKey(sessionId, use.toolUseId, "history")} />}
            </div>
          )}
          {kind === "image" && !running && !run && !q.isPending && fallback && <div className="px-3.5 pb-3.5 pt-1.5">{fallback}</div>}
        </section>
        {children}
      </ChatRow>
  );
}

/** What it was asked: one line, a click shows all of it. */
function Task({ text, id }: { text: string; id: string }) {
  const [open, setOpen] = useCardState(id, false);
  const first = text.split("\n", 1)[0]!;
  return (
    <button type="button" className="block w-full min-w-0 text-left text-small text-muted hover:text-fg" onClick={() => setOpen(!open)} aria-expanded={open} title={open ? undefined : text.slice(0, 600)}>
      {open ? <span className="block max-h-60 overflow-y-auto whitespace-pre-wrap break-words">{text}</span> : <span className="block truncate">{first}</span>}
    </button>
  );
}

const STATE_TONE: Record<ProviderCardState, string> = { asked: "text-warning", denied: "text-muted", running: "", done: "text-success", failed: "text-danger", stopped: "text-muted" };

/** State and time on the right; the time runs while the job does. */
function Status({ run, state }: { run: ProviderRun | null; state: ProviderCardState }) {
  const running = state === "running" && !!run;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  const started = run ? Date.parse(run.startedAt) : NaN;
  const icon = "h-3.5 w-3.5";
  return (
    <span className={cn("flex shrink-0 items-center gap-1.5 text-small tabular-nums", STATE_TONE[state])} role="status" aria-label={tr.states[state]} title={tr.states[state]}>
      {state === "running" ? <Spinner className={icon} /> : state === "done" ? <Check className={icon} /> : state === "asked" ? <Hand className={icon} /> : state === "failed" ? <TriangleAlert className={icon} /> : <CircleSlash className={icon} />}
      {state === "asked" && tr.states.asked}
      {Number.isFinite(started) && <span className="text-muted">{formatDuration(Math.max(0, (run?.endedAt ? Date.parse(run.endedAt) : now) - started))}</span>}
    </span>
  );
}

function StopButton({ runId }: { runId: string }) {
  const [busy, setBusy] = useState(false);
  const stop = async () => {
    setBusy(true);
    try {
      await call("providers.stopRun", { runId });
    } catch (e) {
      toast.error(tr.stopFailed, errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button size="sm" variant="outline" className="shrink-0" onClick={() => void stop()} loading={busy}>
      <Square className="h-2.5 w-2.5 fill-current" /> {tr.stop}
    </Button>
  );
}

function Answer({ text, id }: { text: string; id: string }) {
  const [all, setAll] = useCardState(id, false);
  const long = text.length > LONG_ANSWER || text.split("\n").length > 16;
  return (
    <div>
      <div className={cn(long && !all && "max-h-64 overflow-hidden mask-b-from-70%")}>
        <Markdown text={text} />
      </div>
      {long && (
        <button type="button" className="mt-1.5 text-small text-muted hover:text-fg" onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? tr.less : tr.more}
        </button>
      )}
    </div>
  );
}

/** The way to the answer, folded once the job is over. */
function History({ run, id }: { run: ProviderRun; id: string }) {
  const [open, setOpen] = useCardState(id, false);
  return (
    <div>
      <button type="button" className="flex w-full min-w-0 items-center gap-1.5 text-left text-small text-muted hover:text-fg" onClick={() => setOpen(!open)} aria-expanded={open}>
        <ChevronRight aria-hidden className={cn("h-3.5 w-3.5 shrink-0 text-subtle transition-transform", open && "rotate-90")} />
        <span className="shrink-0">{tr.history}</span>
        <span className="min-w-0 truncate text-subtle">{stepSummary(run.steps)}</span>
        {run.model && <span className="ml-auto shrink-0 font-mono text-caption text-subtle">{run.model}</span>}
      </button>
      <Collapse open={open}>
        <div className="pl-5 pt-2">
          <ProviderFeed steps={run.steps} />
        </div>
      </Collapse>
    </div>
  );
}

function ImagePlaceholder({ aspect, retrying }: { aspect: unknown; retrying: boolean }) {
  const [w, h] = typeof aspect === "string" ? aspect.split(":").map(Number) : [1, 1];
  return (
    <div className="p-3.5">
      <SkeletonRegion label={t.providers.image.loadingImage} className="max-w-full" style={{ aspectRatio: typeof aspect === "string" ? aspect.replace(":", " / ") : "1 / 1", height: "18rem" }}>
        <div className="h-full w-full overflow-hidden rounded-md border border-border bg-surface-2">
          <ImageForge ratio={w! / h! || 1} />
        </div>
      </SkeletonRegion>
      {retrying && <p className="mt-2 text-small text-warning">{tr.steps.retry}</p>}
    </div>
  );
}

/** Where the tool saved the image, from its answer in either language; null when it did not. */
const savedPath = (text: string) => /^(?:Gespeichert|Saved): (.+)$/m.exec(text)?.[1]?.trim() ?? null;

function Images({ run, sessionId, saved }: { run: ProviderRun; sessionId: string; saved: string | null }) {
  const draft = run.projectId ? draftKey(run.projectId, sessionId) : null;
  const last = run.images.at(-1)!;
  const { projectId } = run;
  return (
    <div className="flex flex-col gap-2.5">
      {run.images.map((i) => (
        <ProviderImage key={i.id} image={i} className="max-h-96 w-fit max-w-full" draftKey={draft} projectId={projectId} />
      ))}
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-small">
        {saved && projectId ? (
          <button type="button" className="flex h-7 min-w-0 items-center gap-1.5 rounded-sm bg-surface-2 px-2.5 text-muted transition-colors hover:bg-surface-3 hover:text-fg" onClick={() => useUi.getState().openFile(projectId, saved)} title={saved}>
            <Check aria-hidden className="h-3.5 w-3.5 shrink-0 text-success" />
            <span className="truncate font-mono text-caption">{saved}</span>
          </button>
        ) : (
          <span className="text-warning">{tr.imageUnsaved}</span>
        )}
        <span className="text-caption tabular-nums text-subtle">
          {last.width} × {last.height}
        </span>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={() => useImageDialog.getState().show({ projectId, draftKey: draft, references: [imageReference(last)] })}>
          <Wand2 className="h-3.5 w-3.5" /> {saved ? t.providers.image.edit : tr.openImage}
        </Button>
      </div>
    </div>
  );
}
