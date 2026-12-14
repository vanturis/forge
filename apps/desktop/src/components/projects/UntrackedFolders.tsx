import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ChevronRight, Copy, Eye, EyeOff, Folder, FolderPlus, FolderSearch, Folders, GitBranch, MoreHorizontal, RefreshCw, Undo2 } from "lucide-react";
import type { ProjectWithStatus, UntrackedFolder } from "@forge/protocol";
import { call, keys } from "@/lib/queries";
import { contextItems, copyText } from "@/lib/context-menu";
import { errorMessage } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import { revealPath } from "@/components/workspace/file-links";
import { toast } from "@/stores/toast";
import { useUi } from "@/stores/ui";
import { useProjectFolderDialogs } from "@/stores/project-folders";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
import { DropdownMenu, type MenuItem } from "@/components/ui/dropdown";
import { ErrorBanner } from "@/components/ui/misc";
import { ListSkeleton } from "@/components/ui/skeleton";
import { refreshFolders, relocateProject, useUntracked } from "./ProjectFolderDialogs";
import { t } from "@/i18n";

const m = t.projects.folders;
/** Key of the section in collapsedProjectGroups; group keys are lower-case names and "", so no clash. */
export const UNTRACKED_KEY = ":untracked";
/** Anchor for the palette entry that scrolls to the section. */
export const UNTRACKED_ID = "untracked-folders";

/** Adds a folder found in the folder for new projects as a project; in a group folder it joins that group. */
export async function addUntracked(qc: ReturnType<typeof useQueryClient>, f: UntrackedFolder) {
  try {
    const p = await call("projects.import", { path: f.path, gitEnabled: true, group: f.group });
    await refreshFolders(qc, p.id);
    toast.success(m.added(p.name));
  } catch (e) {
    toast.error(m.addFailed, errorMessage(e));
  }
}

async function setHidden(qc: ReturnType<typeof useQueryClient>, f: UntrackedFolder, hidden: boolean) {
  try {
    await call("projects.hideFolder", { path: f.path, hidden });
    await qc.invalidateQueries({ queryKey: keys.untracked });
    if (hidden) toast.success(m.hidden(f.name));
  } catch (e) {
    toast.error(m.hideFailed, errorMessage(e));
  }
}

/** "Nicht erfasst": folders in the folder for new projects and its group folders that are no project. */
export function UntrackedFolders({ hide }: { hide: boolean }) {
  const qc = useQueryClient();
  const untracked = useUntracked();
  const collapsed = useUi((s) => s.collapsedProjectGroups.includes(UNTRACKED_KEY));
  const toggle = useUi((s) => s.toggleProjectGroup);
  const [showHidden, setShowHidden] = useState(false);
  const d = untracked.data;
  // Without a folder for new projects there is nothing to look at.
  if (hide || (d && !d.root)) return null;
  const folders = d?.folders ?? [];
  const hidden = d?.hidden ?? [];
  if (d && !folders.length && !hidden.length) return null;
  const open = !collapsed;

  return (
    <section id={UNTRACKED_ID} aria-label={m.untrackedTitle} className="mt-6 scroll-mt-4">
      <div className="mb-2 flex h-7 items-center gap-2">
        <button
          type="button"
          onClick={() => toggle(UNTRACKED_KEY, open)}
          aria-expanded={open}
          title={d?.root ? m.untrackedHint(d.root) : undefined}
          className="flex min-w-0 items-center gap-2 rounded-md px-1 py-0.5 text-left text-muted transition-colors duration-120 hover:text-fg"
        >
          <ChevronRight className={cn("h-4 w-4 shrink-0 transition-transform duration-120", open && "rotate-90")} />
          <Folder className="h-4 w-4 shrink-0 text-subtle" />
          <span className="truncate text-body font-semibold text-muted">{m.untrackedTitle}</span>
          <span className="shrink-0 text-caption tabular-nums text-subtle">{d ? m.untrackedCount(folders.length) : ""}</span>
        </button>
        <div className="h-px flex-1 bg-border" />
        <Button size="icon-sm" variant="ghost" className="h-6 w-6 rounded text-subtle" aria-label={m.refresh} title={m.refresh} onClick={() => void untracked.refetch()}>
          <RefreshCw className={cn("h-3.5 w-3.5", untracked.isFetching && "animate-spin")} />
        </Button>
      </div>
      <Collapse open={open} className="-m-1 p-1">
        {untracked.isLoading ? (
          <ListSkeleton rows={3} className="rounded-xl border border-border" label={m.untrackedLoading} />
        ) : untracked.isError ? (
          <ErrorBanner title={m.untrackedFailed}>{errorMessage(untracked.error)}</ErrorBanner>
        ) : (
          <>
            {folders.length > 0 && (
              <ul className="overflow-hidden rounded-xl border border-border bg-surface">
                {folders.map((f) => (
                  <FolderRow key={f.path} f={f} onHide={() => void setHidden(qc, f, true)} />
                ))}
              </ul>
            )}
            {hidden.length > 0 && (
              <div className="mt-2">
                <button type="button" className="flex items-center gap-1.5 px-1 text-caption text-subtle hover:text-fg" onClick={() => setShowHidden((v) => !v)} aria-expanded={showHidden}>
                  <ChevronRight className={cn("h-3 w-3 transition-transform duration-120", showHidden && "rotate-90")} />
                  {showHidden ? m.hideHidden : m.showHidden(hidden.length)}
                </button>
                <Collapse open={showHidden}>
                  <ul className="mt-2 overflow-hidden rounded-xl border border-dashed border-border opacity-80">
                    {hidden.map((f) => (
                      <FolderRow key={f.path} f={f} hidden onHide={() => void setHidden(qc, f, false)} />
                    ))}
                  </ul>
                </Collapse>
              </div>
            )}
          </>
        )}
      </Collapse>
    </section>
  );
}

function FolderRow({ f, hidden = false, onHide }: { f: UntrackedFolder; hidden?: boolean; onHide: () => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const missing = f.missingProject;
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    await work();
    setBusy(false);
  };
  const add = () => void run(() => addUntracked(qc, f));
  const adopt = () => void run(async () => missing && relocateProject(qc, missing, f.path));
  const items = (): MenuItem[] => [
    ...(missing ? [{ label: m.useFor(missing.name), icon: <Undo2 className="h-3.5 w-3.5" />, onSelect: adopt }] : []),
    { label: m.addAsProject, icon: <FolderPlus className="h-3.5 w-3.5" />, onSelect: add },
    hidden ? { label: m.unhide, icon: <Eye className="h-3.5 w-3.5" />, onSelect: onHide } : { label: m.hide, icon: <EyeOff className="h-3.5 w-3.5" />, onSelect: onHide },
    { label: m.showInExplorer, icon: <FolderSearch className="h-3.5 w-3.5" />, onSelect: () => void revealPath(f.path) },
    { label: m.copyPath, icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => copyText(f.path) },
  ];

  return (
    <li className="flex items-center gap-3 border-b border-border px-3 py-2 last:border-b-0" onContextMenu={contextItems(items)}>
      <Folder className="h-4 w-4 shrink-0 text-subtle" />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-body font-semibold text-fg">{f.name}</span>
          {f.hasGit && (
            <span className="inline-flex shrink-0 items-center gap-1 text-caption text-subtle">
              <GitBranch className="h-3 w-3" /> {m.git}
            </span>
          )}
          {f.group && (
            <span className="inline-flex shrink-0 items-center gap-1 text-caption text-subtle">
              <Folders className="h-3 w-3" /> {f.group}
            </span>
          )}
        </div>
        <div className="truncate font-mono text-caption text-subtle" title={f.path}>
          {missing ? <span className="font-sans text-warning">{m.probably(missing.name)}</span> : f.path}
        </div>
      </div>
      {missing ? (
        <Button size="sm" variant="primary" loading={busy} onClick={adopt}>
          <Undo2 className="h-3.5 w-3.5" /> {m.useFor(missing.name)}
        </Button>
      ) : (
        <Button size="sm" loading={busy} onClick={add}>
          <FolderPlus className="h-3.5 w-3.5" /> {m.addAsProject}
        </Button>
      )}
      <Button size="sm" variant="ghost" onClick={onHide}>
        {hidden ? m.unhide : m.hide}
      </Button>
      <DropdownMenu
        trigger={
          <Button size="icon-sm" variant="ghost" className="h-6 w-6 rounded text-subtle" aria-label={m.actions}>
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        }
        items={items()}
      />
    </li>
  );
}

/** Projects whose folder is gone, with a button that takes over the folders found for them. */
export function MissingFoldersBanner({ roots, onShow }: { roots: ProjectWithStatus[]; onShow: () => void }) {
  const qc = useQueryClient();
  const untracked = useUntracked();
  const [busy, setBusy] = useState(false);
  const missing = roots.filter((p) => !p.exists);
  if (!missing.length) return null;
  const ids = new Set(missing.map((p) => p.id));
  const found = [...(untracked.data?.folders ?? []), ...(untracked.data?.hidden ?? [])].filter((f) => f.missingProject && ids.has(f.missingProject.id));
  // One folder per project; a project with two candidates is set by hand.
  const unique = found.filter((f) => found.filter((x) => x.missingProject!.id === f.missingProject!.id).length === 1);

  const applyAll = async () => {
    setBusy(true);
    let ok = 0;
    for (const f of unique) if (await relocateProject(qc, f.missingProject!, f.path, true)) ok++;
    setBusy(false);
    if (ok) toast.success(m.relocatedMany(ok));
  };

  return (
    <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-body">
      <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
      <div className="min-w-0 flex-1">
        <span className="font-semibold text-fg">{m.missingBanner(missing.length)}</span> <span className="text-muted">{unique.length ? m.missingBannerFound(unique.length) : m.missingBannerHint}</span>
      </div>
      <Button size="sm" variant="ghost" onClick={onShow}>
        {m.showMissing}
      </Button>
      {missing.length === 1 && !unique.length && (
        <Button size="sm" onClick={() => useProjectFolderDialogs.getState().openRelocate(missing[0]!)}>
          {m.relocate}
        </Button>
      )}
      {unique.length > 0 && (
        <Button size="sm" variant="primary" loading={busy} onClick={() => void applyAll()}>
          {m.applyFound(unique.length)}
        </Button>
      )}
    </div>
  );
}
