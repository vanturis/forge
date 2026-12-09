import { useState } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, FolderInput as FolderIcon } from "lucide-react";
import type { FolderMove } from "@forge/protocol";
import { call, keys } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import { toast } from "@/stores/toast";
import { useProjectFolderDialogs } from "@/stores/project-folders";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/input";
import { FolderInput } from "./NewProjectDialog";
import { t } from "@/i18n";

const m = t.projects.folders;

/**
 * Folders in the folder for new projects that are no project. Read when the projects page opens and
 * after changes (invalidated), never on a timer or on window focus.
 */
export function useUntracked(enabled = true) {
  return useQuery({ queryKey: keys.untracked, queryFn: () => call("projects.untracked", {}), enabled, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnMount: "always" });
}

/** Everything that shows projects or folders reads again. */
export async function refreshFolders(qc: QueryClient, projectId?: string) {
  await qc.invalidateQueries({ queryKey: keys.projects });
  void qc.invalidateQueries({ queryKey: keys.untracked });
  void qc.invalidateQueries({ queryKey: keys.groupFolders });
  if (projectId) void qc.invalidateQueries({ queryKey: keys.project(projectId) });
}

/** Sets the folder of a missing project; false when it failed (the toast is shown). */
export async function relocateProject(qc: QueryClient, p: { id: string; name: string }, path: string, quiet = false): Promise<boolean> {
  try {
    await call("projects.relocate", { projectId: p.id, path });
    await refreshFolders(qc, p.id);
    if (!quiet) toast.success(m.relocated(p.name));
    return true;
  } catch (e) {
    toast.error(m.relocateFailed, errorMessage(e));
    return false;
  }
}

/**
 * Folders of projects already in a group (null: in any group) go into their group folders, after
 * the same question with the list of what moves where.
 */
export async function sortGroupFolders(qc: QueryClient, group: string | null) {
  try {
    const plan = await call("projects.sortFoldersPlan", { group });
    if (!plan.moves.length) {
      toast.info(m.sortNothing);
      return;
    }
    const answer = await useProjectFolderDialogs.getState().askMove(group, plan.moves, "sort");
    if (answer !== "move") return;
    const r = await call("projects.sortFolders", { projectIds: plan.moves.filter((mv) => !mv.blocker).map((mv) => mv.projectId) });
    await refreshFolders(qc);
    if (r.failed.length) toast.error(m.sortFailed(r.failed.length), r.failed.map((f) => `${f.name}: ${f.error}`).join("\n"));
    if (r.moved) toast.success(m.moved(r.moved));
  } catch (e) {
    toast.error(m.moveFailed, errorMessage(e));
  }
}

/** The question before a folder moves, and setting the folder of a missing project. */
export function ProjectFolderDialogs() {
  const ask = useProjectFolderDialogs((s) => s.ask);
  const relocate = useProjectFolderDialogs((s) => s.relocate);
  return (
    <>
      {ask && <FolderMoveDialog mode={ask.mode} group={ask.group} moves={ask.moves} />}
      {relocate && <RelocateDialog key={relocate.id} project={relocate} />}
    </>
  );
}

function FolderMoveDialog({ mode, group, moves }: { mode: "assign" | "sort"; group: string | null; moves: FolderMove[] }) {
  const answer = useProjectFolderDialogs((s) => s.answer);
  const movable = moves.filter((mv) => !mv.blocker).length;
  const sort = mode === "sort";
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && answer("cancel")}
      title={sort ? m.sortTitle(moves.length) : m.moveTitle(moves.length)}
      description={sort ? m.sortDescription(group) : group ? m.moveIntoGroup(group, moves.length) : m.moveOutOfGroup(moves.length)}
      footer={
        <>
          <Button variant="ghost" className="mr-auto" onClick={() => answer("cancel")}>
            {m.cancel}
          </Button>
          {!sort && <Button onClick={() => answer("keep")}>{m.groupOnly}</Button>}
          <Button variant="primary" disabled={movable === 0} onClick={() => answer("move")} autoFocus>
            {m.move}
          </Button>
        </>
      }
    >
      <MoveList moves={moves} />
      {movable < moves.length && <p className="mt-2 text-caption text-subtle">{sort ? m.sortBlockedNote : m.blockedNote}</p>}
    </Dialog>
  );
}

/** Where each folder goes; a blocked one names why. */
export function MoveList({ moves }: { moves: FolderMove[] }) {
  return (
    <ul className="max-h-64 overflow-y-auto rounded-lg border border-border">
      {moves.map((mv) => (
        <li key={mv.projectId} className="border-b border-border px-3 py-2 last:border-b-0">
          <div className="flex items-center gap-2 text-body font-medium text-fg">
            <span className="truncate">{mv.name}</span>
            {mv.blocker && <span className="shrink-0 text-caption text-warning">{m.blocked}</span>}
          </div>
          <div className={cn("mt-0.5 flex min-w-0 items-center gap-1.5 font-mono text-caption text-muted", mv.blocker && "opacity-60")}>
            <span className="truncate" title={mv.from}>
              {mv.from}
            </span>
            <ArrowRight className="h-3 w-3 shrink-0" />
            <span className="truncate" title={mv.to}>
              {mv.to}
            </span>
          </div>
          {mv.blocker && (
            <div className="mt-1 flex items-start gap-1.5 text-caption text-warning">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              <span>{mv.blocker}</span>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function RelocateDialog({ project }: { project: { id: string; name: string; path: string } }) {
  const qc = useQueryClient();
  const close = useProjectFolderDialogs((s) => s.closeRelocate);
  const untracked = useUntracked();
  const found = [...(untracked.data?.folders ?? []), ...(untracked.data?.hidden ?? [])].filter((f) => f.missingProject?.id === project.id);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const path = value.trim() || (found.length === 1 ? found[0]!.path : "");

  const save = async () => {
    if (!path || busy) return;
    setBusy(true);
    const ok = await relocateProject(qc, project, path);
    setBusy(false);
    if (ok) close();
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && close()}
      title={m.relocateTitle(project.name)}
      description={m.relocateDescription}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            {m.cancel}
          </Button>
          <Button variant="primary" loading={busy} disabled={!path} onClick={() => void save()}>
            {m.relocateSubmit}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={m.oldPath}>
          <div className="truncate rounded-md border border-border bg-surface-2 px-2.5 py-1.5 font-mono text-xs text-muted" title={project.path}>
            {project.path}
          </div>
        </Field>
        {found.length > 0 && (
          <div>
            <div className="mb-1.5 text-xs font-medium text-muted">{m.suggestions}</div>
            <div className="flex flex-col gap-1">
              {found.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setValue(f.path)}
                  aria-pressed={path === f.path}
                  className={cn(
                    "flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-left font-mono text-xs transition-colors duration-120",
                    path === f.path ? "border-accent bg-accent-soft text-fg" : "border-border bg-surface-2 text-muted hover:border-border-strong hover:text-fg",
                  )}
                >
                  <FolderIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{f.path}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <Field label={m.newPath}>
          <FolderInput value={value} onChange={setValue} title={m.pickFolder} />
        </Field>
      </div>
    </Dialog>
  );
}
