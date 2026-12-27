import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArchiveRestore, Check, Download, FileUp, History, Save, X } from "lucide-react";
import { BackupPart, type BackupInfo, type Settings, type SyncVersion } from "@forge/protocol";
import { call, keys, useBackups, useSyncStatus, useSyncVersions } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { pickBackupFile, pickSaveFile } from "@/lib/native";
import { relativeTime } from "@/lib/utils";
import { toast } from "@/stores/toast";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { LoadError } from "@/components/ui/load-error";
import { Badge, EmptyState, ToggleRow } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { locale, t } from "@/i18n";
import { Group, Row } from "./layout";
import { useShown } from "./show-more";

const tb = t.settings.backup;

const REASON: Record<BackupInfo["reason"], string> = tb.reason;

const PART_LABEL: Record<BackupPart, string> = tb.parts;

const PART_HINT: Record<BackupPart, string> = tb.partHints;

/** GitHub lists every sync; the last ones are enough to go back to. */
const MAX_VERSIONS = 20;

export function formatBackupDate(iso: string): string {
  return new Date(iso).toLocaleString(locale, { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function fileName(iso: string) {
  return `forge-backup-${iso.slice(0, 10)}.json`;
}

async function download(b?: BackupInfo) {
  try {
    const target = await pickSaveFile(tb.saveDialogTitle, fileName(b?.createdAt ?? new Date().toISOString()));
    if (!target) return;
    const r = await call("backup.export", { path: target, ...(b?.id ? { id: b.id } : {}) });
    toast.success(tb.saved, r.path);
  } catch (e) {
    toast.error(tb.notSaved, errorMessage(e));
  }
}

type RestoreTarget = { info: BackupInfo; path: string | null };

/** The backups on this computer: when the last one was made, by hand, and as a file. */
export function LocalBackup() {
  const backups = useBackups();
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [restore, setRestore] = useState<RestoreTarget | null>(null);
  const newest = backups.data?.[0];

  const create = async () => {
    setCreating(true);
    try {
      await call("backup.create", {});
      void qc.invalidateQueries({ queryKey: keys.backups });
      toast.success(tb.created);
    } catch (e) {
      toast.error(tb.notCreated, errorMessage(e));
    } finally {
      setCreating(false);
    }
  };

  const importFile = async () => {
    try {
      const path = await pickBackupFile(tb.pickFile);
      if (!path) return;
      setRestore({ info: await call("backup.inspect", { path }), path });
    } catch (e) {
      toast.error(tb.fileUnreadable, errorMessage(e));
    }
  };

  return (
    <Group title={tb.localTitle} description={tb.localInfo}>
      <Row label={tb.lastBackup} description={tb.lastBackupHint}>
        <div className="flex items-center gap-2">
          {backups.isLoading ? <Skeleton className="h-5 w-24 rounded-full" /> : <Badge tone={newest ? "success" : "neutral"}>{newest ? relativeTime(newest.createdAt) : tb.never}</Badge>}
          <Button variant="primary" size="sm" onClick={() => void create()} loading={creating}>
            <Save className="h-3.5 w-3.5" /> {tb.backUpNow}
          </Button>
        </div>
      </Row>
      <Row label={tb.fileLabel} description={tb.fileInfo}>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void download()}>
            <Download className="h-3.5 w-3.5" /> {tb.saveFile}
          </Button>
          <Button size="sm" variant="outline" onClick={() => void importFile()}>
            <FileUp className="h-3.5 w-3.5" /> {tb.restoreFromFile}
          </Button>
        </div>
      </Row>
      {restore && <RestoreDialog key={restore.path} target={restore} onClose={() => setRestore(null)} />}
    </Group>
  );
}

type State = { at: string } & ({ from: "pc"; info: BackupInfo } | { from: "github"; version: SyncVersion; current: boolean });

/** Every state to go back to in one list, newest first: the backups of this computer and, with the sync on, those on GitHub. */
export function EarlierStates({ s }: { s: Settings }) {
  const status = useSyncStatus().data;
  const synced = s.syncEnabled && !!status?.hasKey;
  const backups = useBackups();
  const versions = useSyncVersions(synced);
  const [restore, setRestore] = useState<RestoreTarget | null>(null);
  const [version, setVersion] = useState<SyncVersion | null>(null);
  const states: State[] = [
    ...(backups.data ?? []).map((info) => ({ at: info.createdAt, from: "pc" as const, info })),
    ...(synced ? (versions.data ?? []) : []).slice(0, MAX_VERSIONS).map((v, i) => ({ at: v.date, from: "github" as const, version: v, current: i === 0 })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const more = useShown(states.length, tb.showOlder);
  // Both lists come at once, so no row moves when the slower one arrives.
  const loading = backups.isLoading || (synced && versions.isLoading);
  return (
    <Group title={tb.statesTitle} description={tb.statesInfo}>
      <div className="flex flex-col gap-3 p-4">
        {backups.isError && <LoadError query={backups} />}
        {synced && versions.isError && <LoadError query={versions} />}
        {loading ? (
          <StatesSkeleton />
        ) : states.length ? (
          <div>
            <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
              {states.slice(0, more.shown).map((x) => (
                <div key={x.from === "pc" ? x.info.id : x.version.sha} className="flex items-center gap-3 px-3.5 py-2.5 transition-colors duration-120 hover:bg-surface-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-body">
                      <span className="tabular-nums">{formatBackupDate(x.at)}</span>
                      <span className="text-caption text-subtle">{relativeTime(x.at)}</span>
                      <Badge tone={x.from === "pc" ? "neutral" : "accent"}>{x.from === "pc" ? tb.onThisPc : tb.onGitHub}</Badge>
                      {x.from === "github" && x.current && <Badge tone="success">{tb.versions.current}</Badge>}
                    </div>
                    <div className="truncate text-small text-muted">{x.from === "pc" ? `${REASON[x.info.reason]}: ${x.info.parts.map((p) => p.label).join(", ")}` : x.version.device ? tb.versions.writtenBy(x.version.device) : tb.versions.synced}</div>
                  </div>
                  {x.from === "pc" && (
                    <Button size="icon-sm" variant="ghost" aria-label={tb.download} title={tb.download} onClick={() => void download(x.info)}>
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Button size="sm" variant="outline" disabled={x.from === "github" && x.current} onClick={() => (x.from === "pc" ? setRestore({ info: x.info, path: null }) : setVersion(x.version))}>
                    <ArchiveRestore className="h-3.5 w-3.5" /> {tb.restore.confirm}
                  </Button>
                </div>
              ))}
            </div>
            {more.button}
          </div>
        ) : (
          backups.data && (
            <EmptyState icon={<History className="h-6 w-6" />} title={tb.emptyTitle}>
              {tb.emptyBody}
            </EmptyState>
          )
        )}
      </div>
      {restore && <RestoreDialog key={restore.info.id} target={restore} onClose={() => setRestore(null)} />}
      {version && <VersionRestoreDialog key={version.sha} version={version} onClose={() => setVersion(null)} />}
    </Group>
  );
}

function StatesSkeleton() {
  return (
    <SkeletonRegion label={tb.loading} className="divide-y divide-border overflow-hidden rounded-lg border border-border">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3 px-3.5 py-2.5">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex h-5 items-center gap-2">
              <Skeleton className="h-3 w-36" />
              <Skeleton className="h-2.5 w-16" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
            <div className="flex h-4 items-center">
              <Skeleton className="h-2.5 w-3/5" />
            </div>
          </div>
          <Skeleton className="h-7 w-28" />
        </div>
      ))}
    </SkeletonRegion>
  );
}

/** What a backup and the sync hold, and what they do not: the same for both. */
export function BackupContents() {
  return (
    <Group title={tb.contentsTitle}>
      <div className="grid gap-x-8 gap-y-4 px-4 py-3.5 @2xl:grid-cols-2">
        <Contents title={tb.included.title} items={tb.included.items} yes />
        <Contents title={tb.excluded.title} items={tb.excluded.items} />
      </div>
    </Group>
  );
}

function Contents({ title, items, yes }: { title: string; items: readonly string[]; yes?: boolean }) {
  const Icon = yes ? Check : X;
  return (
    <div>
      <h3 className="mb-1.5 text-body font-semibold">{title}</h3>
      <ul className="flex flex-col gap-1 text-body text-muted">
        {items.map((x) => (
          <li key={x} className="flex gap-2">
            <Icon aria-hidden className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${yes ? "text-success" : "text-subtle"}`} />
            {x}
          </li>
        ))}
      </ul>
    </div>
  );
}

function VersionRestoreDialog({ version, onClose }: { version: SyncVersion; onClose: () => void }) {
  const qc = useQueryClient();
  const all = BackupPart.options;
  const [parts, setParts] = useState<BackupPart[]>(all);
  const toggle = (p: BackupPart, on: boolean) => setParts((cur) => (on ? [...cur, p] : cur.filter((x) => x !== p)));
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={tb.restore.dialogTitle(formatBackupDate(version.date))}
      description={tb.versions.dialogDescription}
      confirmLabel={tb.restore.confirm}
      confirmDisabled={!parts.length}
      onConfirm={async () => {
        try {
          const r = await call("sync.restoreVersion", { sha: version.sha, parts });
          await qc.invalidateQueries();
          toast.success(tb.restore.restored, [tb.restoredParts(r.restored.map((p) => PART_LABEL[p]).join(", ") || tb.versions.nothing), ...r.notes].join(" "));
        } catch (e) {
          toast.error(tb.restore.notRestored, errorMessage(e));
          throw e;
        }
      }}
    >
      <div className="flex flex-col gap-3">
        <div className="text-small text-muted">{tb.restore.question}</div>
        {all.map((p) => (
          <ToggleRow key={p} checked={parts.includes(p)} onChange={(v) => toggle(p, v)} label={PART_LABEL[p]}>
            {p === "projects" ? tb.versions.projectsHint : PART_HINT[p]}
          </ToggleRow>
        ))}
      </div>
    </ConfirmDialog>
  );
}

function RestoreDialog({ target, onClose }: { target: RestoreTarget; onClose: () => void }) {
  const qc = useQueryClient();
  const available = target.info.parts.map((p) => p.part);
  const [parts, setParts] = useState<BackupPart[]>(available);
  const toggle = (p: BackupPart, on: boolean) => setParts((cur) => (on ? [...cur, p] : cur.filter((x) => x !== p)));
  const labels = new Map(target.info.parts.map((p) => [p.part, p.label]));

  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={tb.restore.dialogTitle(formatBackupDate(target.info.createdAt))}
      description={tb.restore.dialogDescription}
      confirmLabel={tb.restore.confirm}
      confirmDisabled={!parts.length}
      onConfirm={async () => {
        try {
          const params = target.path ? { path: target.path, parts } : { id: target.info.id ?? undefined, parts };
          const r = await call("backup.restore", params);
          // Settings, projects and the configuration of the providers all may have changed.
          await qc.invalidateQueries();
          toast.success(tb.restore.restored, [tb.restoredParts(r.restored.map((p) => PART_LABEL[p]).join(", ")), ...r.notes].join(" "));
        } catch (e) {
          toast.error(tb.restore.notRestored, errorMessage(e));
          throw e;
        }
      }}
    >
      <div className="flex flex-col gap-3">
        <div className="text-small text-muted">{tb.restore.question}</div>
        {available.map((p) => (
          <ToggleRow key={p} checked={parts.includes(p)} onChange={(v) => toggle(p, v)} label={PART_LABEL[p]}>
            {p === "settings" || p === "projects" || p === "claude" ? `${labels.get(p)?.replace(/^Claude Code: /, "")}. ` : ""}
            {PART_HINT[p]}
          </ToggleRow>
        ))}
      </div>
    </ConfirmDialog>
  );
}
