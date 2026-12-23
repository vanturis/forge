import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bot, Check, ChevronRight, FilePen, FileText, Globe, ImagePlus, RefreshCw, Square, SquareTerminal, TriangleAlert, Wand2, Wrench, type LucideIcon } from "lucide-react";
import { PROVIDER_NAMES, type ProviderRun, type ProviderStep, type ProviderStepKind, type SessionEventBody } from "@forge/protocol";
import { imageReference, ProviderImage } from "@/components/providers/provider-image";
import { ProviderTile } from "@/components/providers/ProviderLogo";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
import { IconTile, Spinner } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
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
import { t } from "@/i18n";

const tr = t.providers.run;
/** steps on screen while a job runs; the rest is behind the arrow */
const LIVE_STEPS = 4;
const SHOWN_FILES = 8;
/** An answer longer than this is cut with "Mehr anzeigen". */
const LONG_ANSWER = 420;

const STEP_ICONS: Record<ProviderStepKind, LucideIcon> = {
  read: FileText,
  edit: FilePen,
  command: SquareTerminal,
  web: Globe,
  image: ImagePlus,
  agent: Bot,
  tool: Wrench,
  retry: RefreshCw,
};

type CardState = "asked" | "denied" | "running" | "done" | "failed" | "stopped";
type Kind = ProviderRun["kind"];
const KINDS: Record<string, Kind> = { ask_provider: "ask", delegate_task: "task", generate_image: "image" };

/** The job behind a tool call; new states arrive as provider.run. */
export function useProviderRun(sessionId: string, toolUseId: string, enabled = true) {
  return useQuery({
    queryKey: keys.providerCall(sessionId, toolUseId),
    queryFn: () => call("providers.run", { sessionId, toolUseId }),
    staleTime: Infinity,
    enabled,
  });
}

function cardState(call: "waiting" | "denied" | "running" | "ok" | "error" | "unknown", run: ProviderRun | null | undefined, text: string): CardState {
  if (call === "waiting") return "asked";
  if (call === "denied") return "denied";
  if (run) return run.status;
  if (call === "running" || IN_BACKGROUND.test(text)) return "running";
  return call === "error" ? "failed" : call === "unknown" ? "stopped" : "done";
}

/**
 * A job another provider does for Claude, as a card of its own with the provider's mark: what it was
 * asked, its steps while it works, then the answer, the changed files or the image.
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
  call: "waiting" | "denied" | "running" | "ok" | "error" | "unknown";
  /** the image from Claude's history, once FORGE no longer keeps the job */
  fallback?: ReactNode;
  /** policy block and approval, below the card */
  children?: ReactNode;
}) {
  const [open, setOpen] = useCardState(cardKey(sessionId, use.toolUseId, "open"), false);
  // Before the approval nothing runs, so there is nothing to ask for.
  const q = useProviderRun(sessionId, use.toolUseId, toolCall !== "waiting" && toolCall !== "denied");
  const run = q.data ?? null;
  const kind = KINDS[forgeToolName(use.name) ?? ""] ?? "ask";
  const provider = run?.provider ?? providerOf(use.input, result?.text);
  const state = cardState(toolCall, run, result?.text ?? "");
  const task = String(use.input[kind === "image" ? "prompt" : "task"] ?? "").trim();
  const running = state === "running";
  // The end of the call without a stored job: what Claude got to read says why.
  const problem = state === "failed" ? (run?.error ?? result?.text ?? null) : null;

  return (
    <ChatRow className="text-body" markerClassName="mt-3.5" marker={<StateMark state={state} />}>
      <section aria-label={provider ? PROVIDER_NAMES[provider] : tr.other} data-provider-card={state} className={cn("overflow-hidden rounded-lg border bg-surface shadow-xs", state === "asked" ? "border-warning/40" : state === "failed" ? "border-danger/40" : "border-border")}>
        <header className="flex min-w-0 items-center gap-2.5 px-3 py-2.5">
          {provider ? (
            <ProviderTile id={provider} />
          ) : (
            <IconTile size="sm">
              <Bot className="h-4 w-4" />
            </IconTile>
          )}
          <button type="button" className="group/card flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setOpen(!open)} aria-expanded={open} title={open ? t.chat.details.hide : t.chat.details.show}>
            <span className="min-w-0 flex-1">
              <span className="flex min-w-0 items-baseline gap-1.5">
                <span className="shrink-0 font-semibold">{provider ? PROVIDER_NAMES[provider] : tr.other}</span>
                <span className="shrink-0 text-small text-muted">{tr.kinds[kind]}</span>
              </span>
              {/* The approval below has the whole task. */}
              {state !== "asked" && <span className="block truncate text-small text-subtle">{task.split("\n", 1)[0]}</span>}
            </span>
            <Meta run={run} state={state} />
            <ChevronRight aria-hidden className={cn("h-3.5 w-3.5 shrink-0 text-subtle transition-transform group-hover/card:text-fg", open && "rotate-90")} />
          </button>
          {running && run && <StopButton runId={run.id} />}
        </header>

        <Collapse open={open}>
          <div className="flex flex-col gap-3 line-t px-3 py-3">
            <Part label={tr.task}>
              <div className="max-h-72 overflow-y-auto text-muted">
                <Markdown text={task} />
              </div>
            </Part>
            {run && run.steps.length > 0 && !running && (
              <Part label={tr.stepCount(run.stepCount)}>
                <Steps steps={run.steps} />
              </Part>
            )}
            {run?.model && (
              <Part label={t.providers.settings.model}>
                <span className="font-mono text-small text-muted">{run.model}</span>
              </Part>
            )}
          </div>
        </Collapse>

        {running && kind !== "image" && (
          <div className="line-t px-3 py-2.5">
            <Steps steps={run?.steps.slice(-LIVE_STEPS) ?? []} live />
          </div>
        )}
        {running && kind === "image" && (
          <div className="line-t p-3">
            <SkeletonRegion label={t.providers.image.loadingImage} className="max-w-full" style={{ aspectRatio: typeof use.input.aspect === "string" ? use.input.aspect.replace(":", " / ") : "1 / 1", height: "16rem" }}>
              <Skeleton className="h-full w-full rounded-md" />
            </SkeletonRegion>
            {run?.steps.at(-1)?.kind === "retry" && <p className="mt-2 text-small text-warning">{tr.steps.retry}</p>}
          </div>
        )}
        {problem && (
          <div className="flex gap-2 line-t px-3 py-2.5 text-small text-danger">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 whitespace-pre-wrap break-words">{problem}</span>
          </div>
        )}
        {state === "done" && kind !== "image" && run?.answer && <Answer text={run.answer} id={cardKey(sessionId, use.toolUseId, "answer")} />}
        {kind === "image" && !running && (run?.images.length ? <Images run={run} sessionId={sessionId} saved={savedPath(result?.text ?? "")} /> : !run && !q.isPending && fallback ? <div className="line-t px-3 pb-3 pt-1">{fallback}</div> : null)}
        {run && !running && (run.files.length > 0 || run.denied.length > 0) && <Outcome run={run} />}
      </section>
      {children}
    </ChatRow>
  );
}

function StateMark({ state }: { state: CardState }) {
  const label = tr.states[state];
  if (state === "running") return <Spinner className="h-3.5 w-3.5 text-accent" />;
  if (state === "done") return <Check role="img" aria-label={label} className="h-3.5 w-3.5 text-success" />;
  return (
    <span role="img" aria-label={label} className={cn("block h-2 w-2 rounded-full", state === "asked" ? "animate-soft-pulse bg-warning" : state === "failed" ? "bg-danger" : state === "denied" ? "border-[1.5px] border-danger" : "border-[1.5px] border-subtle")} />
  );
}

/** Time and state on the right; the time runs while the job does. */
function Meta({ run, state }: { run: ProviderRun | null; state: CardState }) {
  const running = state === "running" && !!run;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  const started = run ? Date.parse(run.startedAt) : NaN;
  const ended = run?.endedAt ? Date.parse(run.endedAt) : now;
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-caption tabular-nums text-subtle">
      <span className={cn(state === "asked" && "text-warning", state === "failed" && "text-danger", state === "running" && "text-accent")}>{tr.states[state]}</span>
      {Number.isFinite(started) && <span>· {formatDuration(Math.max(0, ended - started))}</span>}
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

function Part({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 text-caption font-semibold uppercase tracking-[0.08em] text-subtle">{label}</div>
      {children}
    </div>
  );
}

/** While the job runs, a fixed number of lines: the chat does not jump with every step. */
function Steps({ steps, live = false }: { steps: ProviderStep[]; live?: boolean }) {
  return (
    <ol className={cn("flex flex-col gap-1 text-small", live && "min-h-23")}>
      {live && !steps.length && <li className="flex h-5 items-center text-subtle">{tr.starting}</li>}
      {steps.map((s, i) => {
        const Icon = STEP_ICONS[s.kind];
        const current = live && i === steps.length - 1;
        return (
          <li key={i} className={cn("flex h-5 min-w-0 items-center gap-2", current ? "text-fg" : "text-muted")}>
            <Icon aria-hidden className={cn("h-3.5 w-3.5 shrink-0", s.failed || s.kind === "retry" ? "text-warning" : current ? "animate-soft-pulse text-accent" : "text-subtle")} />
            <span className="shrink-0">{tr.steps[s.kind]}</span>
            {s.detail && (
              <span className="min-w-0 truncate font-mono text-caption text-subtle" title={s.detail}>
                {s.detail}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Answer({ text, id }: { text: string; id: string }) {
  const [all, setAll] = useCardState(id, false);
  const long = text.length > LONG_ANSWER || text.split("\n").length > 8;
  return (
    <div className="line-t px-3 py-2.5">
      <div className={cn("relative", long && !all && "max-h-36 overflow-hidden mask-b-from-60%")}>
        <Markdown text={text} />
      </div>
      {long && (
        <button type="button" className="mt-1 text-small text-muted hover:text-fg" onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? tr.less : tr.more}
        </button>
      )}
    </div>
  );
}

function Outcome({ run }: { run: ProviderRun }) {
  const { projectId } = run;
  return (
    <footer className="flex flex-col gap-1.5 line-t px-3 py-2.5">
      {run.files.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label={tr.files(run.files.length)}>
          <span className="mr-0.5 text-small text-muted">{tr.files(run.files.length)}</span>
          {run.files.slice(0, SHOWN_FILES).map((f) => (
            <button
              key={f}
              type="button"
              className="flex h-6 max-w-72 items-center gap-1.5 rounded-sm bg-surface-2 px-2 text-caption text-muted transition-colors hover:bg-surface-3 hover:text-fg"
              title={f}
              onClick={() => projectId && useUi.getState().openFile(projectId, f)}
            >
              <FilePen aria-hidden className="h-3 w-3 shrink-0 text-subtle" />
              <span className="truncate font-mono">{f}</span>
            </button>
          ))}
          {run.files.length > SHOWN_FILES && <span className="text-caption text-subtle">+{run.files.length - SHOWN_FILES}</span>}
        </div>
      )}
      {run.denied.length > 0 && (
        <div className="flex items-start gap-2 text-small text-warning">
          <TriangleAlert aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 break-words">
            {tr.denied}: <span className="font-mono text-caption">{run.denied.join(", ")}</span>
          </span>
        </div>
      )}
    </footer>
  );
}

/** Where the tool saved the image, from its answer in either language; null when it did not. */
const savedPath = (text: string) => /^(?:Gespeichert|Saved): (.+)$/m.exec(text)?.[1]?.trim() ?? null;

function Images({ run, sessionId, saved }: { run: ProviderRun; sessionId: string; saved: string | null }) {
  const draft = run.projectId ? draftKey(run.projectId, sessionId) : null;
  const last = run.images.at(-1)!;
  const { projectId } = run;
  return (
    <div className="flex flex-col gap-2.5 line-t p-3">
      {run.images.map((i) => (
        <ProviderImage key={i.id} image={i} className="max-h-96 w-fit max-w-full" draftKey={draft} projectId={projectId} />
      ))}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {saved && projectId ? (
          <button type="button" className="flex h-6 min-w-0 items-center gap-1.5 rounded-sm bg-surface-2 px-2 text-caption text-muted transition-colors hover:bg-surface-3 hover:text-fg" onClick={() => useUi.getState().openFile(projectId, saved)} title={saved}>
            <Check aria-hidden className="h-3 w-3 shrink-0 text-success" />
            <span className="truncate font-mono">{saved}</span>
          </button>
        ) : (
          <span className="text-small text-warning">{tr.imageUnsaved}</span>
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

