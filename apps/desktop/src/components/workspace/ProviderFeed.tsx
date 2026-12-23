import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bot, ChevronRight, FilePen, FileText, Globe, ImagePlus, MessageSquareText, RefreshCw, SquareTerminal, Wrench, type LucideIcon } from "lucide-react";
import type { ProviderFile, ProviderRun, ProviderStep, ProviderStepKind } from "@forge/protocol";
import { DiffRows } from "@/components/git/DiffView";
import { Collapse } from "@/components/ui/collapse";
import { ErrorBanner } from "@/components/ui/misc";
import { CodeSkeleton } from "@/components/ui/skeleton";
import { contextItems, copyText } from "@/lib/context-menu";
import { call, keys } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import { Markdown } from "./Markdown";
import { t } from "@/i18n";

const tr = t.providers.run;
const SHOWN_FILES = 6;

export const STEP_ICONS: Record<ProviderStepKind, LucideIcon> = {
  read: FileText,
  edit: FilePen,
  command: SquareTerminal,
  web: Globe,
  image: ImagePlus,
  agent: Bot,
  tool: Wrench,
  retry: RefreshCw,
  say: MessageSquareText,
};

/** "3 gelesen, 2 Befehle": what happened, for the folded history. */
export function stepSummary(steps: ProviderStep[]): string {
  const n = new Map<Exclude<ProviderStepKind, "say">, number>();
  for (const s of steps) if (s.kind !== "say") n.set(s.kind, (n.get(s.kind) ?? 0) + 1);
  return [...n].map(([kind, count]) => tr.counts[kind](count)).join(", ");
}

/**
 * What the provider does and says, line by line. While it works, a box of fixed height that follows
 * the last line, so the chat below does not jump with every step.
 */
export function ProviderFeed({ steps, live = false }: { steps: ProviderStep[]; live?: boolean }) {
  const box = useRef<HTMLOListElement>(null);
  const following = useRef(true);
  useEffect(() => {
    const el = box.current;
    if (live && el && following.current) el.scrollTop = el.scrollHeight;
  }, [steps, live]);
  return (
    <ol
      ref={box}
      onScroll={(e) => {
        const el = e.currentTarget;
        following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
      }}
      className={cn("flex flex-col gap-1.5 overflow-y-auto text-body", live ? "h-44" : "max-h-96")}
    >
      {!steps.length && <li className="flex h-5 items-center text-small text-subtle">{tr.starting}</li>}
      {steps.map((s, i) => {
        const Icon = STEP_ICONS[s.kind];
        const current = live && i === steps.length - 1;
        if (s.kind === "say")
          return (
            <li key={i} className="flex min-w-0 gap-2 py-0.5">
              <Icon aria-label={tr.says} className="mt-0.75 h-3.5 w-3.5 shrink-0 text-subtle" />
              <div className="min-w-0">
                <Markdown text={s.detail} />
              </div>
            </li>
          );
        return (
          <li key={i} className={cn("flex min-h-5 min-w-0 items-center gap-2 text-small", current ? "text-fg" : "text-muted")}>
            <Icon aria-hidden className={cn("h-3.5 w-3.5 shrink-0", s.failed || s.kind === "retry" ? "text-warning" : "text-subtle", current && "animate-soft-pulse")} />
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

/** The files a job changed, each with its lines; a click unfolds the diff right here. */
export function ProviderChanges({ run }: { run: ProviderRun }) {
  const [all, setAll] = useState(false);
  const shown = all ? run.files : run.files.slice(0, SHOWN_FILES);
  const add = run.files.reduce((n, f) => n + (f.additions ?? 0), 0);
  const del = run.files.reduce((n, f) => n + (f.deletions ?? 0), 0);
  return (
    <div>
      <div className="mb-1.5 flex items-baseline gap-2 text-small">
        <span className="font-semibold">{tr.files(run.files.length)}</span>
        {run.snapshot && <Lines additions={add} deletions={del} />}
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
        {shown.map((f) => (
          <ChangedFile key={f.path} run={run} file={f} startOpen={run.files.length === 1} />
        ))}
      </ul>
      {run.files.length > SHOWN_FILES && (
        <button type="button" className="mt-1.5 text-small text-muted hover:text-fg" onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? tr.less : `${tr.more} (+${run.files.length - SHOWN_FILES})`}
        </button>
      )}
    </div>
  );
}

function Lines({ additions, deletions }: { additions: number | null; deletions: number | null }) {
  return (
    <span className="flex shrink-0 gap-1.5 font-mono text-caption tabular-nums">
      <span className="text-success">+{additions ?? 0}</span>
      <span className="text-danger">-{deletions ?? 0}</span>
    </span>
  );
}

function ChangedFile({ run, file, startOpen }: { run: ProviderRun; file: ProviderFile; startOpen: boolean }) {
  // Without git there is nothing to compare, and a binary file has no lines.
  const canDiff = !!run.snapshot && file.additions !== null;
  const [open, setOpen] = useState(startOpen && canDiff);
  const openFile = () => run.projectId && useUi.getState().openFile(run.projectId, file.path);
  return (
    <li onContextMenu={contextItems(() => [
      { label: tr.openFile, icon: <FileText className="h-3.5 w-3.5" />, onSelect: openFile },
      { label: t.workspace.fileTree.copyPath, onSelect: () => copyText(file.path) },
    ])}>
      <div className="flex h-8 min-w-0 items-center gap-2 bg-surface-2/50 pl-2 pr-1.5">
        <button type="button" className="flex h-full min-w-0 flex-1 items-center gap-2 text-left" onClick={() => (canDiff ? setOpen(!open) : openFile())} aria-expanded={canDiff ? open : undefined} title={file.path}>
          <ChevronRight aria-hidden className={cn("h-3.5 w-3.5 shrink-0 text-subtle transition-transform", open && "rotate-90", !canDiff && "opacity-0")} />
          <span className="min-w-0 truncate font-mono text-small">{file.path}</span>
          {canDiff ? <Lines additions={file.additions} deletions={file.deletions} /> : run.snapshot && <span className="shrink-0 text-caption text-subtle">{tr.binary}</span>}
        </button>
        <button type="button" onClick={openFile} aria-label={`${tr.openFile}: ${file.path}`} title={tr.openFile} className="grid h-6 w-6 shrink-0 place-items-center rounded-sm text-subtle hover:bg-surface-3 hover:text-fg">
          <FileText className="h-3.5 w-3.5" />
        </button>
      </div>
      <Collapse open={open}>
        <FileDiffView runId={run.id} path={file.path} enabled={open} />
      </Collapse>
    </li>
  );
}

function FileDiffView({ runId, path, enabled }: { runId: string; path: string; enabled: boolean }) {
  const q = useQuery({ queryKey: keys.providerDiff(runId, path), queryFn: () => call("providers.diff", { runId, path }), enabled, staleTime: Infinity });
  if (q.isError)
    return (
      <div className="p-2">
        <ErrorBanner>{errorMessage(q.error)}</ErrorBanner>
      </div>
    );
  if (!q.data) return <CodeSkeleton lines={6} label={tr.loadingDiff} />;
  return <DiffRows lines={q.data.lines} className="max-h-72 bg-bg" />;
}
