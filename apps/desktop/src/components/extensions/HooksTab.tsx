import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Save, ShieldAlert } from "lucide-react";
import type { AgentId } from "@forge/protocol";
import { call } from "@/lib/queries";
import { errorMessage, RpcCallError } from "@/lib/rpc";
import { toast } from "@/stores/toast";
import { Button } from "@/components/ui/button";
import { CodeEditor } from "@/components/ui/code-editor";
import { ExternalChangeBanner, useFileDraft } from "@/components/ui/file-draft";
import { LoadError } from "@/components/ui/load-error";
import { LabelWithInfo, SectionTitle } from "@/components/ui/misc";
import { EditorSkeleton, Skeleton } from "@/components/ui/skeleton";
import { Select } from "@/components/ui/select";
import { DiscardDialog } from "./DiscardDialog";
import { agentText } from "@/lib/agents";
import { t } from "@/i18n";

const m = t.extensions.hooks;

type HookScope = "user" | "project" | "local";

const EXAMPLES: Record<AgentId, string> = {
  claude: `{
  "PostToolUse": [
    { "matcher": "Write|Edit", "hooks": [{ "type": "command", "command": "pnpm lint --fix" }] }
  ]
}`,
  codex: `{
  "PostToolUse": [
    { "matcher": "apply_patch", "hooks": [{ "type": "command", "command": "pnpm lint --fix" }] }
  ]
}`,
  antigravity: `{
  "lint": {
    "PostToolUse": [
      { "matcher": "write_file", "hooks": [{ "type": "command", "command": "pnpm lint --fix" }] }
    ]
  }
}`,
};

/** Hooks that apply only to the user in one project exist in Claude Code alone. */
export function HooksTab({ agent = "claude", projectId }: { agent?: AgentId; projectId?: string }) {
  const labels = m.scopes[agent];
  const [scope, setScope] = useState<HookScope>("user");
  const [leaveTo, setLeaveTo] = useState<HookScope | null>(null);
  const q = useQuery({ queryKey: ["hooks", agent, scope, projectId], queryFn: () => call("config.hooksRead", { scope, projectId, agent }) });
  const [trusting, setTrusting] = useState(false);
  const trust = async () => {
    setTrusting(true);
    try {
      await call("config.hooksTrust", { agent, scope, projectId });
      toast.success(m.trusted);
      await q.refetch();
    } catch (e) {
      toast.error(m.notTrusted, errorMessage(e));
    } finally {
      setTrusting(false);
    }
  };
  const [saving, setSaving] = useState(false);
  const { draft, setDraft, dirty, externalChange, expectedVersion, reload, keepEditing } = useFileDraft(q.data?.hooks, q.data?.mtimeMs, `${agent}/${scope}`);
  const save = useCallback(async () => {
    if (draft === null || externalChange) return;
    setSaving(true);
    try {
      await call("config.hooksWrite", { agent, scope, projectId, hooks: draft, expectedMtimeMs: expectedVersion });
      toast.success(m.saved, q.data?.path);
      await q.refetch();
    } catch (e) {
      toast.error(m.notSaved, errorMessage(e));
      if (e instanceof RpcCallError && e.code === "CONFLICT") void q.refetch();
    } finally {
      setSaving(false);
    }
  }, [draft, externalChange, agent, scope, projectId, expectedVersion, q]);
  return (
    <section className="rounded-xl border border-border bg-surface shadow-sm p-4">
      <SectionTitle>
        <LabelWithInfo info={agent === "claude" ? m.info : agentText(m.infoOther[agent], agent)}>{m.title}</LabelWithInfo>
      </SectionTitle>
      <div className="mb-2 flex items-center gap-2">
        <Select
          value={scope}
          onChange={(v) => (dirty ? setLeaveTo(v) : setScope(v))}
          className="w-64"
          aria-label={m.scope}
          options={[
            { value: "user", label: labels.user },
            ...(projectId
              ? [
                  { value: "project" as const, label: labels.project },
                  ...(agent === "claude" ? [{ value: "local" as const, label: m.scopes.claude.local }] : []),
                ]
              : []),
          ]}
        />
        {q.isLoading ? (
          <div className="min-w-0 flex-1">
            <Skeleton className="h-2.5 w-64 max-w-full rounded-sm" />
          </div>
        ) : (
          <span className="min-w-0 flex-1 truncate font-mono text-caption text-subtle">{q.data?.path}</span>
        )}
        <Button size="sm" variant="primary" onClick={() => void save()} disabled={!dirty || externalChange} loading={saving}>
          <Save className="h-3.5 w-3.5" /> {m.save}
        </Button>
      </div>
      {externalChange && (
        <div className="mb-2">
          <ExternalChangeBanner onReload={reload} onKeep={keepEditing} />
        </div>
      )}
      {!!q.data?.untrusted && !dirty && (
        <div className="mb-2 flex items-center gap-3 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-small" role="note">
          <ShieldAlert className="h-4 w-4 shrink-0 text-warning" />
          <span className="min-w-0 flex-1">{m.untrusted(q.data.untrusted)}</span>
          <Button size="sm" onClick={() => void trust()} loading={trusting}>
            {m.trust}
          </Button>
        </div>
      )}
      {q.isError && <LoadError query={q} />}
      {q.isLoading ? (
        <EditorSkeleton className="h-105" />
      ) : (
        <div className="h-105">
          <CodeEditor value={draft ?? q.data?.hooks ?? "{}"} onChange={setDraft} language="json" onSave={() => void save()} ariaLabel={m.editorAria} />
        </div>
      )}
      <DiscardDialog open={!!leaveTo} onClose={() => setLeaveTo(null)} onDiscard={() => leaveTo && setScope(leaveTo)} />
      <details className="mt-3 text-small text-muted">
        <summary className="cursor-pointer">{m.example}</summary>
        <pre className="mt-2 rounded-md bg-bg p-2 font-mono">{EXAMPLES[agent]}</pre>
      </details>
    </section>
  );
}
