import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Database, FileInput, FileKey, Layers, Play, RotateCw, Server, Square } from "lucide-react";
import type { DevService, DevToolsConfig, Project, TestDbState } from "@forge/protocol";
import { call, keys, useDevServer, useDevServices, useDevTools, useTestDb } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { toast } from "@/stores/toast";
import { useUi, type DevToolsSection } from "@/stores/ui";
import { cn } from "@/lib/utils";
import { PICK_FRAME } from "@/components/ui/bar";
import { Button } from "@/components/ui/button";
import { CodeEditor } from "@/components/ui/code-editor";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import { LoadError } from "@/components/ui/load-error";
import { ErrorBanner, InfoTip } from "@/components/ui/misc";
import { EditorSkeleton, Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Row, SwitchRow, type SettingsSectionDef } from "@/components/settings/layout";
import { DevServerPanel, hostOf, useDevActions } from "@/components/workspace/DevServer";
import { ServicesSection } from "./ServicesSection";
import { t } from "@/i18n";

const m = t.devtools;

const AUTOSAVE_MS = 800;
const ENV_KEY_RE = /^[^\S\n]*(?:export[^\S\n]+)?([A-Za-z_][A-Za-z0-9_.-]*)[^\S\n]*=/gm;

/** Variable names in .env text, in order, without duplicates. */
export function envKeys(text: string): string[] {
  return [...new Set([...text.matchAll(ENV_KEY_RE)].map((m) => m[1]!))];
}

type DbPatch = Partial<Omit<DevToolsConfig["database"], "password">>;

/**
 * Dev tools of a project: four tiles on top, each with its state and its one switch, below them the
 * chosen one. Dev server with command and output, a test environment (.env) and a local PostgreSQL for
 * it and the tests. Worktrees share the settings with their project; dev server and test database (a
 * copy, own port) are their own.
 */
export function DevToolsTab({ project }: { project: Project }) {
  const owner = project.parentId ?? project.id;
  const config = useDevTools(owner);
  const qc = useQueryClient();
  const section = useUi((s) => s.devToolsSection);
  const setSection = useUi((s) => s.setDevToolsSection);

  const update = useCallback(
    async (patch: { env?: string; useEnv?: boolean; database?: DbPatch; services?: DevService[] }, quiet = false) => {
      try {
        const next = await call("devtools.update", { projectId: owner, ...patch });
        qc.setQueryData(keys.devTools(owner), next);
        if (patch.services) for (const id of new Set([owner, project.id])) void qc.invalidateQueries({ queryKey: keys.devServices(id) });
        void qc.invalidateQueries({ queryKey: keys.testDb(owner) });
        if (project.id !== owner) void qc.invalidateQueries({ queryKey: keys.testDb(project.id) });
        if (!quiet) toast.saved();
        return true;
      } catch (e) {
        toast.error(m.notSaved, errorMessage(e));
        return false;
      }
    },
    [owner, project.id, qc],
  );

  const failed = config.isError || (!config.isLoading && !config.data);
  return (
    <div className="@container h-full overflow-y-auto px-6 pb-6 pt-4">
      <div className="mx-auto flex h-full min-h-112 max-w-6xl flex-col gap-4">
        <nav className="grid shrink-0 grid-cols-2 gap-3 @4xl:grid-cols-4" aria-label={m.navLabel}>
          <ServerTile project={project} active={section === "server"} onSelect={() => setSection("server")} />
          <ServicesTile projectId={project.id} services={config.data?.services} active={section === "services"} onSelect={() => setSection("services")} />
          <EnvTile config={config.data} loading={config.isLoading} active={section === "env"} onSelect={() => setSection("env")} onUse={(useEnv) => void update({ useEnv })} />
          <DbTile dbId={project.id} active={section === "database"} onSelect={() => setSection("database")} />
        </nav>
        <div key={section} className="min-h-0 flex-1 animate-fade-in">
          {section === "server" ? (
            <DevServerSection project={project} />
          ) : failed ? (
            <LoadError query={config} instead />
          ) : section === "services" ? (
            config.data ? (
              <ServicesSection project={project} config={config.data} save={(services) => update({ services })} />
            ) : (
              <SkeletonRegion label={m.services.loading} className="grid h-full gap-3 @3xl:grid-cols-[17rem_minmax(0,1fr)]">
                <div className="flex flex-col gap-1">
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="h-12 w-full rounded-md" />
                  ))}
                </div>
                <div className="rounded-xl border border-border bg-bg" />
              </SkeletonRegion>
            )
          ) : section === "database" ? (
            config.data ? (
              <TestDbSection dbId={project.id} config={config.data} update={update} isWorktree={!!project.parentId} />
            ) : (
              <TestDbSkeleton isWorktree={!!project.parentId} />
            )
          ) : config.data ? (
            <TestEnvSection owner={owner} config={config.data} update={update} />
          ) : (
            <TestEnvSkeleton />
          )}
        </div>
      </div>
    </div>
  );
}

export const SECTIONS: ReadonlyArray<SettingsSectionDef<DevToolsSection>> = [
  { id: "server", ...m.sections.server, Icon: Server },
  { id: "services", ...m.sections.services, Icon: Layers },
  { id: "env", ...m.sections.env, Icon: FileKey },
  { id: "database", ...m.sections.database, Icon: Database },
];

const DOT = { on: "bg-success", busy: "bg-warning animate-soft-pulse", bad: "bg-danger", off: "bg-subtle" } as const;
type Tone = keyof typeof DOT;

/** One of the four tools: what it is, how it stands and its switch. A click anywhere else shows it below. */
function Tile({ id, active, onSelect, tone, state, loading, children }: { id: DevToolsSection; active: boolean; onSelect: () => void; tone: Tone; state: string; loading: boolean; children?: ReactNode }) {
  const { Icon, label, hint } = SECTIONS.find((x) => x.id === id)!;
  return (
    <div className={cn("relative flex h-15 min-w-0 items-center gap-3 px-3.5", active ? PICK_FRAME : "rounded-lg border border-border bg-surface transition-colors duration-120 hover:border-border-strong")}>
      <button onClick={onSelect} aria-current={active ? "page" : undefined} aria-label={label} title={hint} className="absolute inset-0 rounded-lg" />
      <Icon className={cn("pointer-events-none relative hidden h-4.5 w-4.5 shrink-0 @2xl:block", active ? "text-accent" : "text-muted")} />
      <span className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-body font-medium">{label}</span>
        {loading ? (
          <span className="flex h-4 items-center">
            <Skeleton className="h-2.5 w-20 rounded-sm" />
          </span>
        ) : (
          <span className="flex min-w-0 items-center gap-1.5 text-small text-muted">
            <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT[tone])} />
            <span className="truncate">{state}</span>
          </span>
        )}
      </span>
      <span className="relative flex shrink-0 items-center">{!loading && children}</span>
    </div>
  );
}

/** Start or stop in a tile: a word where there is room, else the icon alone. */
function RunButton({ running, busy, disabled, onStart, onStop, start, stop, primary, iconOnly }: { iconOnly?: boolean; running: boolean; busy?: boolean; disabled?: boolean; onStart: () => void; onStop: () => void; start: string; stop: string; primary?: boolean }) {
  const label = running ? stop : start;
  return (
    <Button size="sm" variant={running || !primary ? "outline" : "primary"} className={cn("px-2", !iconOnly && "@6xl:px-3")} onClick={running ? onStop : onStart} loading={busy} disabled={disabled || busy} aria-label={label} title={label}>
      {running ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3.5 w-3.5" />}
      {!iconOnly && <span className="hidden @6xl:inline">{label}</span>}
    </Button>
  );
}

function ServerTile({ project, active, onSelect }: { project: Project; active: boolean; onSelect: () => void }) {
  const query = useDevServer(project.id);
  const s = query.data;
  const { start, stop } = useDevActions(project.id);
  const w = t.workspace.devServer;
  const [tone, state]: [Tone, string] =
    s?.status === "running"
      ? s.url
        ? ["on", hostOf(s.url)]
        : ["busy", m.server.starting]
      : s?.status === "failed" || (s?.status === "exited" && s.exitCode !== 0)
        ? ["bad", s.status === "failed" ? w.startFailed : `${w.exited}${s.exitCode !== null ? w.exitCode(s.exitCode) : ""}`]
        : ["off", s?.effectiveCommand ? w.stopped : w.noCommand];
  return (
    <Tile id="server" active={active} onSelect={onSelect} tone={tone} state={state} loading={query.isLoading}>
      <RunButton primary running={s?.status === "running"} disabled={!s?.effectiveCommand && s?.status !== "running"} onStart={() => void start()} onStop={() => void stop()} start={w.start} stop={w.stop} />
    </Tile>
  );
}

/** All further processes at once: how many run, and one switch for the lot. */
function ServicesTile({ projectId, services, active, onSelect }: { projectId: string; services: DevService[] | undefined; active: boolean; onSelect: () => void }) {
  const qc = useQueryClient();
  const query = useDevServices(projectId);
  const [busy, setBusy] = useState(false);
  const states = query.data ?? [];
  const running = states.filter((s) => s.status === "running").length;
  const bad = states.some((s) => s.status === "failed" || (s.status === "exited" && s.exitCode !== 0));
  const n = services?.length ?? 0;
  const all = async (method: "devserver.start" | "devserver.stop") => {
    setBusy(true);
    const done = await Promise.allSettled((services ?? []).map((s) => call(method, { projectId, service: s.id })));
    setBusy(false);
    void qc.invalidateQueries({ queryKey: keys.devServices(projectId) });
    const failed = done.find((r) => r.status === "rejected");
    if (failed) toast.error(m.services.notAll, errorMessage(failed.reason));
  };
  return (
    <Tile id="services" active={active} onSelect={onSelect} tone={bad ? "bad" : running ? "on" : "off"} state={!n ? m.services.noneShort : m.services.running(running, n)} loading={!services || query.isLoading}>
      {n > 0 && <RunButton running={running > 0} busy={busy} onStart={() => void all("devserver.start")} onStop={() => void all("devserver.stop")} start={m.services.startAll} stop={m.services.stopAll} iconOnly />}
    </Tile>
  );
}

function EnvTile({ config, loading, active, onSelect, onUse }: { config: DevToolsConfig | undefined; loading: boolean; active: boolean; onSelect: () => void; onUse: (on: boolean) => void }) {
  const n = config ? envKeys(config.env).length : 0;
  const on = !!config?.useEnv && n > 0;
  return (
    <Tile id="env" active={active} onSelect={onSelect} tone={on ? "on" : "off"} state={config && !config.useEnv ? m.env.switchedOff : n ? m.env.count(n) : m.env.none} loading={loading}>
      {config && <Switch checked={config.useEnv} onChange={onUse} label={m.env.use} title={m.env.use} />}
    </Tile>
  );
}

const DB_TONE: Record<TestDbState["status"], Tone> = { running: "on", installing: "busy", starting: "busy", stopping: "busy", failed: "bad", stopped: "off" };

/** Start, stop and restart of the test database, shared by its tile and its section. */
function useDbActions(dbId: string) {
  const qc = useQueryClient();
  const query = useTestDb(dbId);
  const [busy, setBusy] = useState(false);
  const act = async (method: "testdb.start" | "testdb.stop", errorTitle: string) => {
    setBusy(true);
    try {
      qc.setQueryData(keys.testDb(dbId), await call(method, { projectId: dbId }));
    } catch (e) {
      toast.error(errorTitle, errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const start = () => act("testdb.start", m.db.notStarted);
  const stop = () => act("testdb.stop", m.db.notStopped);
  const status = query.data?.status;
  return { query, state: query.data, running: status === "running", working: busy || status === "installing" || status === "starting" || status === "stopping", start, stop, restart: () => stop().then(start) };
}

function DbTile({ dbId, active, onSelect }: { dbId: string; active: boolean; onSelect: () => void }) {
  const { query, state, running, working, start, stop } = useDbActions(dbId);
  const status = state?.status ?? "stopped";
  const text = status === "running" && state ? `127.0.0.1:${/:(\d+)\//.exec(state.url)?.[1] ?? ""}` : m.db.status[status];
  return (
    <Tile id="database" active={active} onSelect={onSelect} tone={DB_TONE[status]} state={text} loading={query.isLoading}>
      <RunButton running={running} busy={working} onStart={() => void start()} onStop={() => void stop()} start={m.db.start} stop={m.db.stop} />
    </Tile>
  );
}

/** Command and output in one box that fills the page, like a terminal. */
function DevServerSection({ project }: { project: Project }) {
  const qc = useQueryClient();
  const dev = useDevServer(project.id).data;
  const saveCommand = async (devCommand: string | null) => {
    try {
      await call("projects.update", { projectId: project.id, devCommand });
      await qc.invalidateQueries({ queryKey: keys.project(project.id) });
      void qc.invalidateQueries({ queryKey: keys.devServer(project.id) });
      toast.saved();
    } catch (e) {
      toast.error(m.notSaved, errorMessage(e));
    }
  };
  return (
    <div className="h-full overflow-hidden rounded-xl border border-border bg-bg">
      <DevServerPanel
        project={project}
        controls={false}
        command={
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span aria-hidden className="select-none font-mono text-subtle">
              $
            </span>
            <input
              key={project.devCommand ?? ""}
              defaultValue={project.devCommand ?? ""}
              placeholder={dev?.effectiveCommand ?? m.server.commandPlaceholder}
              className="h-7 min-w-0 flex-1 rounded-sm bg-transparent px-1.5 font-mono text-small text-fg outline-none transition-colors duration-120 placeholder:text-muted hover:bg-surface-2 focus:bg-surface-2"
              aria-label={m.server.commandAria}
              spellCheck={false}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              onBlur={(e) => {
                const v = e.target.value.trim() || null;
                if (v !== project.devCommand) void saveCommand(v);
              }}
            />
            <InfoTip>
              <div className="flex flex-col gap-1.5">
                <p>{m.server.commandDescription}</p>
                <p>{m.server.description}</p>
              </div>
            </InfoTip>
          </span>
        }
      />
    </div>
  );
}

function dbDescription(version: string | undefined, isWorktree: boolean) {
  return isWorktree ? m.db.descriptionWorktree(version ?? "17") : m.db.description(version ?? "17");
}

const DB_GRID = "grid gap-4 @4xl:h-full @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]";
const DB_CARD = "self-start divide-y divide-border rounded-xl border border-border bg-surface";

/** A settings row with a placeholder for its control (input width or a switch). */
function RowSkeleton({ control }: { control: string }) {
  return (
    <div className="flex items-center justify-between gap-6 px-4 py-3.5">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-5 items-center">
          <Skeleton className="h-3 w-28 rounded-sm" />
        </div>
        <div className="mt-0.5 flex h-4 items-center">
          <Skeleton className="h-2.5 w-3/5 rounded-sm" />
        </div>
      </div>
      <Skeleton className={control} />
    </div>
  );
}

function TestDbSkeleton({ isWorktree }: { isWorktree: boolean }) {
  return (
    <div className={DB_GRID}>
      <SkeletonRegion label={m.db.loading} className={DB_CARD}>
        <div className="flex flex-col gap-2.5 px-4 py-3.5">
          <Skeleton className="h-3 w-32 rounded-sm" />
          <Skeleton className="h-8 w-full" />
        </div>
        {!isWorktree && <RowSkeleton control="h-8 w-28" />}
        <RowSkeleton control="h-8 w-44" />
        <RowSkeleton control="h-8 w-44" />
        <RowSkeleton control="h-5 w-9 rounded-full" />
      </SkeletonRegion>
      <div className="h-64 rounded-xl border border-border bg-bg @4xl:h-full" />
    </div>
  );
}

const ENV_DESCRIPTION = (
  <div className="flex flex-col gap-1.5">
    <p>{m.env.description1}</p>
    <p>{m.env.description2}</p>
  </div>
);

function TestEnvSkeleton() {
  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex h-7 items-center">
        <Skeleton className="h-2.5 w-2/5 rounded-sm" />
      </div>
      <div className="min-h-0 flex-1">
        <EditorSkeleton className="rounded-lg" label={m.env.loading} />
      </div>
    </div>
  );
}

function TestDbSection({
  dbId,
  config,
  update,
  isWorktree,
}: {
  dbId: string;
  config: DevToolsConfig;
  update: (patch: { database: DbPatch }, quiet?: boolean) => Promise<boolean>;
  isWorktree: boolean;
}) {
  const qc = useQueryClient();
  const { state, running, working, restart } = useDbActions(dbId);
  const [resetting, setResetting] = useState(false);
  const db = config.database;

  /** Port and name apply from the next start; a running server keeps the old ones until then. */
  const saveDb = async (patch: DbPatch) => {
    const ok = await update({ database: patch }, running);
    if (ok && running && (patch.port !== undefined || patch.name !== undefined)) toast.info(m.db.saved, m.db.afterRestart);
  };
  const percent = Math.round((state?.progress ?? 0) * 100);

  return (
    <div className={DB_GRID}>
      <div className={DB_CARD}>
        <div className="flex flex-col gap-2.5 px-4 py-3.5">
          <span className="flex items-center gap-1.5 text-body">
            {m.db.url} <InfoTip>{dbDescription(state?.version, isWorktree)}</InfoTip>
          </span>
          <ConnectionUrl url={state?.url ?? ""} />
          {state?.status === "installing" && (
            <div className="flex flex-col gap-1.5" role="status">
              <div className="text-small text-muted">{m.db.downloading(percent)}</div>
              <div className="h-1.5 overflow-hidden rounded-full bg-fg/[0.08]">
                <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${percent}%` }} />
              </div>
            </div>
          )}
          {state?.error && <ErrorBanner title={m.db.startFailed}>{state.error}</ErrorBanner>}
        </div>
        {!isWorktree && (
          <Row label={m.db.port} description={m.db.portDescription}>
          <Input
            key={db.port}
            type="number"
            min={1024}
            max={65535}
            defaultValue={db.port}
            className="w-28 font-mono text-small"
            aria-label={m.db.portAria}
            onBlur={(e) => {
              const port = Number(e.target.value);
              if (!Number.isInteger(port) || port < 1024 || port > 65535) {
                e.target.value = String(db.port);
                return toast.error(m.db.invalidPort, m.db.invalidPortHint);
              }
              if (port !== db.port) void saveDb({ port });
            }}
          />
        </Row>
        )}
        <Row label={m.db.name} description={m.db.nameDescription}>
          <Input
            key={db.name}
            defaultValue={db.name}
            className="w-44 font-mono text-small"
            aria-label={m.db.nameAria}
            onBlur={(e) => {
              const name = e.target.value.trim();
              if (name === db.name) return;
              if (!/^[a-z_][a-z0-9_]{0,62}$/.test(name)) {
                e.target.value = db.name;
                return toast.error(m.db.invalidName, m.db.invalidNameHint);
              }
              void saveDb({ name });
            }}
          />
        </Row>
        <Row label={m.db.envVar} description={m.db.envVarDescription}>
          <Input
            key={db.envVar ?? ""}
            defaultValue={db.envVar ?? ""}
            placeholder="DATABASE_URL"
            className="w-44 font-mono text-small"
            aria-label={m.db.envVarAria}
            onBlur={(e) => {
              const v = e.target.value.trim() || null;
              if (v === db.envVar) return;
              if (v && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(v)) {
                e.target.value = db.envVar ?? "";
                return toast.error(m.db.invalidEnvVar, m.db.invalidEnvVarHint);
              }
              void saveDb({ envVar: v });
            }}
          />
        </Row>
        <SwitchRow
          label={m.db.withDevServer}
          description={m.db.withDevServerDescription}
          checked={db.withDevServer}
          onChange={(withDevServer) => void saveDb({ withDevServer })}
        />
        <Row label={m.db.resetLabel} description={m.db.resetHint}>
          <Button size="sm" variant="danger-ghost" onClick={() => setResetting(true)} disabled={working || !state?.initialized}>
            {m.db.reset}
          </Button>
        </Row>
      </div>

      <div className="flex h-64 min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-bg @4xl:h-full">
        <div className="flex h-10 shrink-0 items-center gap-2 rule-b px-3 text-small">
          <span className="flex-1 text-muted">{m.db.log}</span>
          {running && (
            <Button size="sm" variant="ghost" onClick={() => void restart()} disabled={working}>
              <RotateCw className="h-3.5 w-3.5" /> {m.db.restart}
            </Button>
          )}
        </div>
        <DbLog dbId={dbId} state={state} />
      </div>

      <ConfirmDialog
        open={resetting}
        onOpenChange={setResetting}
        title={m.db.resetTitle}
        description={m.db.resetDescription(db.name)}
        confirmLabel={m.db.resetConfirm}
        danger
        onConfirm={async () => {
          const wasRunning = running;
          try {
            qc.setQueryData(keys.testDb(dbId), await call("testdb.reset", { projectId: dbId }));
          } catch (e) {
            toast.error(m.db.notReset, errorMessage(e));
            throw e;
          }
          if (!wasRunning) {
            toast.success(m.db.resetDone);
            return;
          }
          // The reset is done; a failed start must not ask for another reset.
          try {
            qc.setQueryData(keys.testDb(dbId), await call("testdb.start", { projectId: dbId }));
            toast.success(m.db.resetDone, m.db.runningAgain);
          } catch (e) {
            toast.error(m.db.resetNotRestarted, errorMessage(e));
          }
        }}
      />
    </div>
  );
}

function ConnectionUrl({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error(m.db.notCopied, m.db.clipboardUnavailable);
    }
  };
  return (
    <div className="flex items-center gap-2">
      <Input readOnly value={url} className="min-w-0 flex-1 font-mono text-small" aria-label={m.db.url} onFocus={(e) => e.target.select()} />
      <Button size="icon-sm" variant="ghost" onClick={() => void copy()} aria-label={m.db.copyUrl} title={m.db.copyUrl}>
        {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
      </Button>
    </div>
  );
}

function DbLog({ dbId, state }: { dbId: string; state: TestDbState | undefined }) {
  const log = useQuery({ queryKey: [...keys.testDb(dbId), "log", state?.status], queryFn: () => call("testdb.log", { projectId: dbId }), staleTime: 0, placeholderData: (prev) => prev });
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [log.data]);
  if (log.isLoading)
    return (
      <SkeletonRegion label={m.db.loadingLog} className="flex flex-col gap-1.5 px-3 py-2">
        {[80, 65, 90, 45].map((w, i) => (
          <div key={i} className="flex h-3.5 items-center">
            <Skeleton className="h-2.5 rounded-sm" style={{ width: `${w}%` }} />
          </div>
        ))}
      </SkeletonRegion>
    );
  const text = log.data?.text.trim();
  if (!text) return <p className="px-3 py-2 text-small text-subtle">{state && !state.installed ? m.db.firstStartInfo : m.db.noLog}</p>;
  return (
    <pre ref={ref} className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-all px-3 py-2 font-mono text-caption leading-[1.45] text-muted">
      {text}
    </pre>
  );
}

function TestEnvSection({ owner, config, update }: { owner: string; config: DevToolsConfig; update: (patch: { env?: string; useEnv?: boolean }, quiet?: boolean) => Promise<boolean> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const files = useQuery({ queryKey: [...keys.devTools(owner), "envFiles"], queryFn: () => call("devtools.envFiles", { projectId: owner }), staleTime: 10_000 });
  const text = draft ?? config.env;
  const names = envKeys(text);

  // Saves shortly after the last key; leaving the tab saves what is still pending.
  const latest = useRef({ draft, saved: config.env });
  latest.current = { draft, saved: config.env };
  // Only the text that was sent is cleared: keys typed while saving stay in the draft.
  const saveDraft = useCallback(
    (sent: string) => void update({ env: sent }).then((ok) => ok && setDraft((d) => (d === sent ? null : d))),
    [update],
  );
  useEffect(() => {
    if (draft === null || draft === config.env) return;
    const t = setTimeout(() => saveDraft(draft), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [draft, config.env, saveDraft]);
  useEffect(
    () => () => {
      const { draft: d, saved } = latest.current;
      if (d !== null && d !== saved) void update({ env: d }, true);
    },
    [update],
  );

  const importFile = async (name: string) => {
    try {
      const { text: content } = await call("devtools.readEnvFile", { projectId: owner, name });
      const cur = text.trimEnd();
      setDraft(cur ? `${cur}\n\n${m.env.importedFrom(name)}\n${content.trimEnd()}\n` : `${content.trimEnd()}\n`);
      toast.info(m.env.imported(name), m.env.importedHint);
    } catch (e) {
      toast.error(m.env.notImported, errorMessage(e));
    }
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex h-7 shrink-0 items-center gap-2 text-small text-muted">
        <span className="min-w-0 truncate" title={names.join(", ")}>
          {!config.useEnv ? m.env.off : names.length ? names.join(", ") : m.env.empty}
        </span>
        <InfoTip>{ENV_DESCRIPTION}</InfoTip>
        <span className="flex-1" />
        {(files.data?.length ?? 0) > 0 && (
          <DropdownMenu
            header={m.env.fromFileHeader}
            trigger={
              <Button size="sm" variant="ghost">
                <FileInput className="h-3.5 w-3.5" /> {m.env.fromFile}
              </Button>
            }
            items={(files.data ?? []).map((f) => ({ label: f, onSelect: () => void importFile(f) }))}
          />
        )}
      </div>
      <div className={cn("min-h-0 flex-1 transition-opacity duration-200", !config.useEnv && "opacity-60")}>
        <CodeEditor value={text} onChange={setDraft} language="text" ariaLabel={m.env.title} onSave={() => draft !== null && saveDraft(draft)} />
      </div>
    </div>
  );
}
