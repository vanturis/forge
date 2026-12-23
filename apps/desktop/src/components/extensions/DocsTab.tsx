import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Blocks, Bot, Plus } from "lucide-react";
import type { AgentId, ConfigDoc, ConfigDocKind } from "@forge/protocol";
import { call } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import { toast } from "@/stores/toast";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { LoadError } from "@/components/ui/load-error";
import { Badge, EmptyState, SectionTitle } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { CreateDocDialog } from "./CreateDocDialog";
import { DiscardDialog } from "./DiscardDialog";
import { DocEditor } from "./DocEditor";
import { agentText } from "@/lib/agents";
import { extensionKeys } from "./sections";
import { t } from "@/i18n";

// deleteNote must match deleteDoc in packages/sidecar/src/config/claude-config.ts.
const KIND_TEXT: Record<ConfigDocKind, (typeof t.extensions.docs)["skill"]> = t.extensions.docs;

/** Skills and subagents: list on the left, editor on the right. */
export function DocsTab({ kind, agent = "claude", projectId }: { kind: ConfigDocKind; agent?: AgentId; projectId?: string }) {
  const qc = useQueryClient();
  const docs = useQuery({ queryKey: extensionKeys.docs(kind, agent, projectId), queryFn: () => call("config.docs", { kind, projectId, agent }) });
  const [selected, setSelected] = useState<ConfigDoc | null>(null);
  const [dirty, setDirty] = useState(false);
  /** picked or created while the open one has unsaved changes */
  const [leaveTo, setLeaveTo] = useState<ConfigDoc | null>(null);
  const select = (d: ConfigDoc) => {
    if (selected && d.name === selected.name && d.scope === selected.scope) return;
    if (dirty) setLeaveTo(d);
    else setSelected(d);
  };
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<ConfigDoc | null>(null);
  const m = t.extensions.docs;
  const k = KIND_TEXT[kind];
  const refresh = () => qc.invalidateQueries({ queryKey: ["docs", kind] });

  return (
    <div className="grid grid-cols-[260px_minmax(0,1fr)] gap-4">
      <section className="rounded-xl border border-border bg-surface shadow-sm p-3">
        <SectionTitle
          action={
            <Button size="icon-sm" variant="ghost" aria-label={k.create} onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" />
            </Button>
          }
        >
          {k.title}
        </SectionTitle>
        {docs.isLoading && (
          <SkeletonRegion label={k.loading} className="flex flex-col gap-0.5">
            {[60, 45, 70, 50].map((w, i) => (
              <div key={i} className="flex flex-col gap-1 px-2 py-1.5">
                <div className="flex h-5 items-center gap-1.5">
                  <Skeleton className="h-3" style={{ width: `${w}%` }} />
                  <Skeleton className="h-5 w-12 rounded-full" />
                </div>
                <Skeleton className="h-2.5 w-4/5" />
              </div>
            ))}
          </SkeletonRegion>
        )}
        {docs.isError && <LoadError query={docs} title={k.notLoaded} />}
        {docs.data?.length === 0 && <p className="px-1 text-small text-muted">{k.none}</p>}
        <ul className="flex flex-col gap-0.5">
          {docs.data?.map((d) => (
            <li key={`${d.scope}:${d.name}`}>
              <button
                onClick={() => select(d)}
                className={cn(
                  "w-full rounded-md px-2 py-1.5 text-left",
                  selected?.name === d.name && selected.scope === d.scope ? "bg-surface-3" : "hover:bg-surface-2",
                )}
              >
                <div className="flex items-center gap-1.5 text-body">
                  <span className="truncate">{d.name}</span>
                  <Badge>{d.scope === "user" ? m.scopeGlobal : m.scopeProject}</Badge>
                </div>
                {d.description && <div className="line-clamp-2 text-caption text-subtle">{d.description}</div>}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="min-w-0 rounded-xl border border-border bg-surface shadow-sm p-4">
        {selected ? (
          <DocEditor key={`${selected.scope}:${selected.name}`} doc={selected} agent={agent} projectId={projectId} onDelete={() => setDeleting(selected)} onDirty={setDirty} />
        ) : (
          <EmptyState icon={kind === "skill" ? <Blocks className="h-8 w-8" /> : <Bot className="h-8 w-8" />} title={k.pick}>
            {agentText(k.intro, agent)}
          </EmptyState>
        )}
      </section>
      <CreateDocDialog
        kind={kind}
        agent={agent}
        open={creating}
        onOpenChange={setCreating}
        projectId={projectId}
        onCreated={(d) => {
          void refresh();
          select(d);
        }}
      />
      <DiscardDialog open={!!leaveTo} onClose={() => setLeaveTo(null)} onDiscard={() => setSelected(leaveTo)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={k.deleteTitle(deleting?.name ?? "")}
        description={agentText(k.deleteNote, agent)}
        confirmLabel={m.delete}
        danger
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await call("config.docDelete", { kind, scope: deleting.scope, name: deleting.name, projectId, agent });
            toast.success(k.deleted, deleting.name);
            setSelected(null);
            void refresh();
          } catch (e) {
            toast.error(m.notDeleted, errorMessage(e));
            throw e;
          }
        }}
      />
    </div>
  );
}
