import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Folders } from "lucide-react";
import { call, keys, useProjects } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { groupKey, groupNames, splitProjects } from "@/lib/project-tree";
import { cn } from "@/lib/utils";
import { toast } from "@/stores/toast";
import { useProjectGroupDialogs } from "@/stores/project-groups";
import { useProjectFolderDialogs } from "@/stores/project-folders";
import { useUi } from "@/stores/ui";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Checkbox, ToggleRow } from "@/components/ui/misc";
import { ListSkeleton, Skeleton } from "@/components/ui/skeleton";
import { ProjectIcon } from "./ProjectIcon";
import { MoveList, ProjectFolderDialogs, refreshFolders } from "./ProjectFolderDialogs";
import { t } from "@/i18n";

const m = t.projects.groups;
const fm = t.projects.folders;
const MAX_LENGTH = 60;

const refresh = refreshFolders;

/**
 * Projects in the folder for new projects can take their folder along into the group's folder (or
 * back out). The user is asked; null: cancelled, otherwise the projects whose folder moves.
 */
async function folderChoice(projectIds: string[], group: string | null): Promise<Set<string> | null> {
  const plan = await call("projects.folderPlan", { projectIds, group }).catch(() => null);
  if (!plan?.moves.length) return new Set();
  const answer = await useProjectFolderDialogs.getState().askMove(group, plan.moves);
  if (answer === "cancel") return null;
  return new Set(answer === "move" ? plan.moves.filter((mv) => !mv.blocker).map((mv) => mv.projectId) : []);
}

/** Puts a project into a group (null: out of its group); false when it failed or was cancelled (a toast tells). */
export async function setProjectGroup(qc: QueryClient, p: { id: string; name: string }, group: string | null): Promise<boolean> {
  const move = await folderChoice([p.id], group);
  if (!move) return false;
  try {
    const next = await call("projects.update", { projectId: p.id, group, ...(move.has(p.id) ? { moveFolder: true } : {}) });
    await refresh(qc, p.id);
    if (next.group) useProjectGroupDialogs.getState().removeEmptyGroup(next.group);
    toast.success(next.group ? m.saved(next.name, next.group) : m.removed(next.name), move.size ? fm.moved(1) : undefined);
    return true;
  } catch (e) {
    toast.error(move.size ? fm.moveFailed : m.notSaved, errorMessage(e));
    return false;
  }
}

/** Puts several projects into one group with a single toast; false when one of them failed. */
export async function moveProjectsToGroup(qc: QueryClient, projects: readonly { id: string; name: string }[], group: string): Promise<boolean> {
  if (projects.length === 1) return setProjectGroup(qc, projects[0]!, group);
  const move = await folderChoice(projects.map((p) => p.id), group);
  if (!move) return false;
  const results = await Promise.allSettled(projects.map((p) => call("projects.update", { projectId: p.id, group, ...(move.has(p.id) ? { moveFolder: true } : {}) })));
  await refresh(qc);
  const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failed) {
    toast.error(m.notSaved, errorMessage(failed.reason));
    return false;
  }
  useProjectGroupDialogs.getState().removeEmptyGroup(group);
  const first = results[0] as PromiseFulfilledResult<{ group: string | null }>;
  toast.success(m.moved(projects.length, first.value.group ?? group), move.size ? fm.moved(move.size) : undefined);
  return true;
}

/** What renaming or dissolving does to the group's folder; loads while a dialog for the group is open. */
function useGroupFolder(group: string | null) {
  return useQuery({ queryKey: [...keys.groupFolders, "info", group ?? ""], queryFn: () => call("projects.groupFolderInfo", { group: group! }), enabled: !!group, staleTime: 0, gcTime: 0 });
}

/** The switch for the group's folder: hidden without folder, off and explained when a project in it is busy. */
function FolderOption({ info, checked, onChange, label, hint }: { info: ReturnType<typeof useGroupFolder>; checked: boolean; onChange: (v: boolean) => void; label: string; hint: (path: string) => string }) {
  if (info.isLoading) return <Skeleton className="mt-4 h-9 w-full" />;
  const d = info.data;
  if (!d?.exists || !d.path) return null;
  const blocked = d.moves.filter((mv) => mv.blocker);
  return (
    <div className="mt-4 flex flex-col gap-2">
      <ToggleRow checked={checked && !blocked.length} onChange={onChange} label={label} disabled={blocked.length > 0}>
        {hint(d.path)}
      </ToggleRow>
      {blocked.length > 0 && <MoveList moves={blocked} />}
    </div>
  );
}

/** Assigning, renaming and dissolving groups, wherever they were asked for. */
export function ProjectGroupDialogs() {
  const s = useProjectGroupDialogs();
  return (
    <>
      {s.assign && <AssignDialog key={s.assign.projectId} target={s.assign} onClose={s.close} />}
      {s.create && <CreateDialog key={s.create.group ?? ""} group={s.create.group} onClose={s.close} />}
      {s.rename && <RenameDialog key={s.rename} group={s.rename} onClose={s.close} />}
      <DissolveDialog group={s.dissolve} onClose={s.close} />
      <ProjectFolderDialogs />
    </>
  );
}

function AssignDialog({ target, onClose }: { target: { projectId: string; name: string; group: string | null }; onClose: () => void }) {
  const qc = useQueryClient();
  const projects = useProjects();
  const [value, setValue] = useState(target.group ?? "");
  const [busy, setBusy] = useState(false);
  const emptyGroups = useProjectGroupDialogs((s) => s.emptyGroups);
  const existing = withEmpty(groupNames(projects.data ?? []), emptyGroups);
  const name = value.trim();
  const unchanged = name === (target.group ?? "");

  const save = async (group: string | null) => {
    setBusy(true);
    const ok = await setProjectGroup(qc, { id: target.projectId, name: target.name }, group);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={m.assignTitle(target.name)}
      description={m.assignDescription}
      footer={
        <>
          {target.group && (
            <Button variant="ghost" className="mr-auto" disabled={busy} onClick={() => void save(null)}>
              {m.removeFromGroup}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            {m.cancel}
          </Button>
          <Button variant="primary" loading={busy} disabled={!name || unchanged} onClick={() => void save(name)}>
            {m.save}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name && !unchanged && !busy) void save(name);
        }}
      >
        <Field label={m.nameLabel}>
          <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={m.namePlaceholder} maxLength={MAX_LENGTH} autoFocus />
        </Field>
      </form>
      {existing.length > 0 && (
        <div className="mt-4">
          <div className="mb-1.5 text-xs font-medium text-muted">{m.existing}</div>
          <div className="flex flex-wrap gap-1.5">
            {existing.map((g) => {
              const current = groupKey(g) === groupKey(name || null);
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => setValue(g)}
                  aria-pressed={current}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-caption transition-colors duration-120",
                    current ? "border-accent bg-accent-soft text-fg" : "border-border bg-surface-2 text-muted hover:border-border-strong hover:text-fg",
                  )}
                >
                  <Folders className="h-3.5 w-3.5" />
                  {g}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Dialog>
  );
}

/** Group names in use plus the empty ones, sorted, each spelling once. */
function withEmpty(names: string[], empty: readonly string[]): string[] {
  const keys = new Set(names.map(groupKey));
  return [...names, ...empty.filter((g) => !keys.has(groupKey(g)))].sort((a, b) => a.localeCompare(b));
}

/**
 * "Gruppe erstellen" (group null: asks for the name) or adding projects to a group. With projects
 * picked they move into the group; without, the group is kept as an empty section to drag into.
 */
function CreateDialog({ group, onClose }: { group: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const projects = useProjects();
  const emptyGroups = useProjectGroupDialogs((s) => s.emptyGroups);
  const [value, setValue] = useState(group ?? "");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const name = value.trim();
  const roots = useMemo(() => splitProjects(projects.data ?? []).roots, [projects.data]);
  const exists = !!name && withEmpty(groupNames(roots), emptyGroups).some((g) => groupKey(g) === groupKey(name));
  const candidates = useMemo(
    () => roots.filter((p) => !name || groupKey(p.group) !== groupKey(name)).sort((a, b) => a.name.localeCompare(b.name)),
    [roots, name],
  );
  const chosen = candidates.filter((p) => picked.has(p.id));
  // Without projects there is nothing to save for a group that is already there.
  const blocked = !name || (chosen.length === 0 && (group !== null || exists));

  const toggle = (id: string, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const save = async () => {
    if (blocked || busy) return;
    // A new group gets its folder in the folder for new projects right away.
    if (group === null && !exists) {
      setBusy(true);
      const made = await call("projects.createGroup", { group: name }).then(
        () => true,
        (e: unknown) => {
          toast.error(m.notSaved, errorMessage(e));
          return false;
        },
      );
      setBusy(false);
      if (!made) return;
      void qc.invalidateQueries({ queryKey: keys.groupFolders });
      void qc.invalidateQueries({ queryKey: keys.untracked });
    }
    if (chosen.length === 0) {
      useProjectGroupDialogs.getState().addEmptyGroup(name);
      // The new section must be visible: no filter for another group, and the projects page.
      useUi.getState().showProjectGroup(null);
      toast.success(m.created(name));
      onClose();
      return;
    }
    setBusy(true);
    const ok = await moveProjectsToGroup(qc, chosen, name);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={group ? m.addTitle(group) : m.create}
      description={group ? m.addDescription : m.createDescription}
      bodyClassName="flex min-h-0 flex-col"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {m.cancel}
          </Button>
          <Button variant="primary" loading={busy} disabled={blocked} onClick={() => void save()}>
            {group ? m.addSubmit : m.createSubmit}
          </Button>
        </>
      }
    >
      {group === null && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Field label={m.nameLabel}>
            <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={m.namePlaceholder} maxLength={MAX_LENGTH} autoFocus />
          </Field>
          {exists && chosen.length === 0 && <p className="mt-1 text-xs text-subtle">{m.alreadyExists}</p>}
        </form>
      )}
      <div className={cn("flex min-h-0 flex-col", group === null && "mt-4")}>
        <div className="mb-1.5 text-xs font-medium text-muted">{m.projectsLabel}</div>
        {projects.isLoading ? (
          <ListSkeleton rows={4} className="rounded-lg border border-border" />
        ) : candidates.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-caption text-subtle">{m.noCandidates}</div>
        ) : (
          <ul className="max-h-64 overflow-y-auto rounded-lg border border-border p-1">
            {candidates.map((p) => {
              const on = picked.has(p.id);
              return (
                <li key={p.id}>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-surface-3">
                    <Checkbox checked={on} onChange={(v) => toggle(p.id, v)} label={p.name} />
                    <ProjectIcon id={p.id} name={p.name} size={18} />
                    <span className="min-w-0 flex-1 truncate text-body text-fg">{p.name}</span>
                    {p.group && (
                      <span className="flex shrink-0 items-center gap-1 text-caption text-subtle">
                        <Folders className="h-3 w-3" />
                        {p.group}
                      </span>
                    )}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Dialog>
  );
}

function RenameDialog({ group, onClose }: { group: string; onClose: () => void }) {
  const qc = useQueryClient();
  const [value, setValue] = useState(group);
  const [busy, setBusy] = useState(false);
  const [withFolder, setWithFolder] = useState(true);
  const info = useGroupFolder(group);
  const name = value.trim();
  const blocked = !name || name === group;
  const moveFolders = withFolder && !!info.data?.exists && !info.data.moves.some((mv) => mv.blocker);

  const save = async () => {
    setBusy(true);
    try {
      await call("projects.renameGroup", { from: group, to: name, moveFolders });
      await refresh(qc);
      // The page filter follows the group to its new name.
      if (useUi.getState().projectGroupFilter === groupKey(group)) useUi.setState({ projectGroupFilter: groupKey(name) });
      toast.success(m.renamed(name));
      onClose();
    } catch (e) {
      toast.error(m.notSaved, errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={m.renameTitle(group)}
      description={m.renameDescription}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {m.cancel}
          </Button>
          <Button variant="primary" loading={busy} disabled={blocked} onClick={() => void save()}>
            {m.save}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!blocked && !busy) void save();
        }}
      >
        <Field label={m.newName}>
          <Input value={value} onChange={(e) => setValue(e.target.value)} maxLength={MAX_LENGTH} autoFocus onFocus={(e) => e.target.select()} />
        </Field>
      </form>
      <FolderOption info={info} checked={withFolder} onChange={setWithFolder} label={fm.renameFolder} hint={fm.renameFolderHint} />
    </Dialog>
  );
}

function DissolveDialog({ group, onClose }: { group: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const projects = useProjects();
  const [withFolder, setWithFolder] = useState(true);
  const info = useGroupFolder(group);
  useEffect(() => setWithFolder(true), [group]);
  const moveFolders = withFolder && !!info.data?.exists && !info.data.moves.some((mv) => mv.blocker);
  const count = group ? (projects.data ?? []).filter((p) => !p.parentId && groupKey(p.group) === groupKey(group)).length : 0;
  return (
    <ConfirmDialog
      open={group !== null}
      onOpenChange={(o) => !o && onClose()}
      title={m.dissolveTitle(group ?? "")}
      description={m.dissolveDescription(count)}
      confirmLabel={m.dissolve}
      onConfirm={async () => {
        if (!group) return;
        try {
          const r = await call("projects.renameGroup", { from: group, to: null, moveFolders });
          await refresh(qc);
          if (useUi.getState().projectGroupFilter === groupKey(group)) useUi.setState({ projectGroupFilter: null });
          toast.success(m.dissolved(group), r.note ?? (moveFolders && info.data?.moves.length ? fm.moved(info.data.moves.length) : undefined));
        } catch (e) {
          toast.error(m.notSaved, errorMessage(e));
          throw e;
        }
      }}
    >
      <FolderOption info={info} checked={withFolder} onChange={setWithFolder} label={fm.dissolveFolder} hint={fm.dissolveFolderHint} />
    </ConfirmDialog>
  );
}
