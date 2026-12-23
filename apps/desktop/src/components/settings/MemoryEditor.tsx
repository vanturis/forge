import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, FileDown, FilePlus2, Pencil } from "lucide-react";
import { AGENT_NAMES, type AgentId, type MemoryScope } from "@forge/protocol";
import { call } from "@/lib/queries";
import { errorMessage, RpcCallError } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import { toast } from "@/stores/toast";
import { Button } from "@/components/ui/button";
import { CodeEditor } from "@/components/ui/code-editor";
import { ExternalChangeBanner, useFileDraft } from "@/components/ui/file-draft";
import { ErrorBanner } from "@/components/ui/misc";
import { EditorSkeleton, Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { Markdown } from "@/components/workspace/Markdown";
import { t } from "@/i18n";

const AUTOSAVE_MS = 1000;

const EMPTY_HINT: Record<MemoryScope, string> = t.settings.memory.emptyHint;
/** Codex stops reading rules at 32 KiB, Antigravity at 24,000 bytes a file. */
const MAX_BYTES: Partial<Record<AgentId, number>> = { codex: 32 * 1024, antigravity: 24_000 };

/**
 * Edit the rules files of a program (CLAUDE.md, AGENTS.md). `scopes` decides which files are offered (global only in the app settings,
 * project + local + global inside a project).
 */
export function MemoryEditor({ agent = "claude", projectId, scopes, height = "h-105" }: { agent?: AgentId; projectId?: string; scopes: MemoryScope[]; height?: string }) {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["memory", agent, projectId ?? "global"], queryFn: () => call("config.memoryList", { projectId, agent }) });
  const files = (list.data ?? []).filter((f) => scopes.includes(f.scope));
  const [scope, setScope] = useState<MemoryScope>(scopes[0]!);
  const current = files.find((f) => f.scope === scope) ?? files[0];

  const doc = useQuery({
    queryKey: ["memoryDoc", agent, projectId ?? "global", current?.scope],
    queryFn: () => call("config.memoryRead", { projectId, scope: current!.scope, agent }),
    enabled: !!current,
  });
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const { draft, setDraft, dirty, externalChange, expectedVersion, reload, keepEditing, markSaved } = useFileDraft(doc.data?.content, doc.data?.mtimeMs, current?.scope);

  const text = draft ?? doc.data?.content ?? "";

  /** true once the draft is in the file */
  const save = useCallback(async (): Promise<boolean> => {
    if (!current || draft === null || externalChange || saving) return false;
    setSaving(true);
    try {
      const written = await call("config.memoryWrite", { projectId, agent, scope: current.scope, content: draft, expectedMtimeMs: expectedVersion });
      // The file now holds the draft; typing on meanwhile stays a draft on top of it, not an outside change.
      markSaved(written.mtimeMs);
      if (doc.data) qc.setQueryData(["memoryDoc", agent, projectId ?? "global", current.scope], { ...doc.data, content: draft, mtimeMs: written.mtimeMs });
      toast.saved();
      void qc.invalidateQueries({ queryKey: ["memory", agent, projectId ?? "global"] });
      return true;
    } catch (e) {
      toast.error(t.settings.memory.notSaved, errorMessage(e));
      if (e instanceof RpcCallError && e.code === "CONFLICT") void doc.refetch();
      return false;
    } finally {
      setSaving(false);
    }
  }, [current, draft, externalChange, saving, expectedVersion, agent, projectId, qc, doc, markSaved]);

  // Whoever comes from Claude Code has rules already; they start as a draft, so nothing is written unseen.
  const takeOver = async () => {
    if (!current) return;
    try {
      const { content } = await call("config.memoryRead", { projectId, scope: current.scope });
      if (content.trim()) setDraft(content);
      else toast.info(t.settings.memory.nothingToTake);
    } catch (e) {
      toast.error(t.settings.memory.notTaken, errorMessage(e));
    }
  };
  const limit = MAX_BYTES[agent];
  const tooLong = limit !== undefined && new TextEncoder().encode(text).length > limit;

  // Saves a second after the last key; leaving the editor saves what is still pending.
  const latestSave = useRef(save);
  /** unsaved changes that may be saved (not against an outside change) */
  const pending = useRef(false);
  useEffect(() => {
    latestSave.current = save;
    pending.current = dirty && !externalChange;
  }, [save, dirty, externalChange]);
  useEffect(() => {
    if (!dirty || externalChange || saving) return;
    const timer = setTimeout(() => void latestSave.current(), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [draft, dirty, externalChange, saving]);
  useEffect(
    () => () => {
      if (pending.current) void latestSave.current();
    },
    [],
  );

  if (list.isLoading)
    return (
      <SkeletonRegion label={t.settings.memory.loading} className="flex flex-col gap-2">
        <div className="flex items-center gap-1.5">
          {scopes.length > 1 && scopes.map((s) => <Skeleton key={s} className="h-6.5 w-20" />)}
          <div className="flex-1" />
          <Skeleton className="h-7 w-24" />
        </div>
        <div className="flex h-4 items-center">
          <Skeleton className="h-2.5 w-72 rounded-sm" />
        </div>
        <EditorSkeleton className={height} />
      </SkeletonRegion>
    );
  if (list.isError) return <ErrorBanner>{errorMessage(list.error)}</ErrorBanner>;
  if (!current) return null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {files.length > 1 &&
          files.map((f) => (
            <button
              key={f.scope}
              onClick={async () => {
                // Switching away from an unsaved draft would lose it.
                if (dirty && !(await save())) return;
                setScope(f.scope);
              }}
              disabled={f.scope !== current.scope && dirty && (externalChange || saving)}
              title={f.scope !== current.scope && dirty && externalChange ? t.settings.memory.resolveFirst : undefined}
              className={cn(
                "rounded-md border px-2.5 py-1 text-small disabled:opacity-40",
                f.scope === current.scope ? "border-accent bg-accent-soft text-fg" : "border-border text-muted hover:text-fg",
              )}
              aria-pressed={f.scope === current.scope}
            >
              {f.label}
              {!f.exists && <span className="ml-1 text-subtle">{t.settings.memory.new}</span>}
            </button>
          ))}
        <div className="flex-1" />
        <Button size="sm" variant="ghost" onClick={() => setPreview(!preview)} aria-pressed={preview}>
          {preview ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} {preview ? t.settings.memory.edit : t.settings.memory.preview}
        </Button>
      </div>
      <div className="truncate font-mono text-caption text-subtle" title={current.path}>{current.path}</div>
      {externalChange && <ExternalChangeBanner onReload={reload} onKeep={keepEditing} />}
      {tooLong && <p className="text-small text-warning">{t.settings.memory.tooLong(AGENT_NAMES[agent], Math.floor(limit / 1024))}</p>}
      {doc.isLoading ? (
        <EditorSkeleton className={height} />
      ) : !current.exists && draft === null ? (
        <div className={cn("flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border", height)}>
          <p className="text-body text-muted">{t.settings.memory.missing}</p>
          <div className="flex gap-2">
            <Button onClick={() => setDraft(EMPTY_HINT[current.scope])}>
              <FilePlus2 className="h-3.5 w-3.5" /> {t.settings.memory.create}
            </Button>
            {agent !== "claude" && (
              <Button variant="ghost" onClick={() => void takeOver()}>
                <FileDown className="h-3.5 w-3.5" /> {t.settings.memory.takeFromClaude}
              </Button>
            )}
          </div>
        </div>
      ) : preview ? (
        <div className={cn("overflow-y-auto rounded-lg border border-border bg-bg p-4", height)}>
          <Markdown text={text} />
        </div>
      ) : (
        <div className={height}>
          <CodeEditor value={text} onChange={setDraft} language="markdown" onSave={() => void save()} ariaLabel={current.label} />
        </div>
      )}
    </div>
  );
}
