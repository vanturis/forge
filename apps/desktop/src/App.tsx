import { Activity, lazy, startTransition, Suspense, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { AlertTriangle, ExternalLink, RotateCw } from "lucide-react";
import { isTauri, rpc } from "@/lib/rpc";
import { openExternal } from "@/lib/native";
import { useUi, type View } from "@/stores/ui";
import { usePageMorph } from "@/lib/page-morph";
import { Sidebar } from "@/components/layout/Sidebar";
import { Toaster } from "@/components/layout/Toaster";
import { ContextMenuHost } from "@/components/layout/ContextMenuHost";
import { ImageDialogHost } from "@/components/providers/ImageDialog";
import { TemplateHost } from "@/components/templates/TemplateHost";
import { SessionUsageDialogHost } from "@/components/usage/SessionUsage";
import { SessionArchiveDialogHost } from "@/components/workspace/SessionArchive";
import { TitleTooltips } from "@/components/ui/title-tooltips";
import { ErrorBoundary } from "@/components/layout/ErrorBoundary";
import { NewProjectDialog } from "@/components/projects/NewProjectDialog";
import { ProjectGroupDialogs } from "@/components/projects/ProjectGroupDialogs";
import { AgentsOffDialog } from "@/components/projects/AgentsSwitch";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { AppUpdateDialog } from "@/components/layout/AppUpdate";
import { InstallRepairBanner, RELEASES_URL } from "@/components/layout/InstallRepair";
import { SetupWizard } from "@/components/setup/SetupWizard";
import { StartUpdateGate } from "@/components/layout/StartUpdateGate";
import { SyncPrompt } from "@/components/setup/SyncPrompt";
import { UsageStatsPrompt } from "@/components/setup/UsageStatsPrompt";
import { SupportDialog } from "@/components/settings/SupportSettings";
import { ClaudeLoginDialog, ClaudeLogoutDialog } from "@/components/settings/ClaudeLoginDialog";
import { Logo } from "@/components/layout/Logo";
import { TitleBar } from "@/components/layout/TitleBar";
import { hasTitleBar } from "@/lib/title-bar";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { HomeView } from "@/views/HomeView";
import { ProjectsView } from "@/views/ProjectsView";
import { WorkspaceView } from "@/views/WorkspaceView";
import { useGlobalShortcuts } from "@/lib/shortcuts";
import { useAlwaysOnTop } from "@/lib/window-options";
import { useNarrowFold } from "@/lib/narrow-window";
import { useUiSounds } from "@/lib/ui-sounds";
import { reopenChatWindows, replaceOldSidecar } from "@/lib/app-install";
import type { ChatWindowTarget } from "@/lib/chat-windows";
import { ChatWindowShell } from "@/views/ChatWindowView";
import { AgentReviewDialog } from "@/components/workspace/AgentReviewDialog";
import { RemoteCheckDialog } from "@/components/git/RemoteCheckDialog";
import { PushAllDialog } from "@/components/git/PushAllDialog";
import { RemoteDialog } from "@/components/git/RemoteDialog";
import { useLanguageSync } from "@/i18n/sync";
import { useDesignSync } from "@/lib/design";
import { MenuDialogSkeleton } from "@/components/settings/MenuDialog";
import { DesignPrompt } from "@/components/setup/DesignPrompt";
import { LowPowerOffer } from "@/components/setup/LowPowerOffer";
import { t } from "@/i18n";

/** A view loaded later. Once its code is there it renders at once: `lazy` alone still suspends on its first render, and the skeleton would flash into the transition. */
function preloadable(load: () => Promise<ComponentType>) {
  let ready: ComponentType | null = null;
  const get = () => load().then((view) => (ready = view));
  const Lazy = lazy(() => get().then((view) => ({ default: view })));
  function View() {
    // Fixed per mount: another component type would mount the view a second time.
    const [Ready] = useState(() => ready);
    return Ready ? <Ready /> : <Lazy />;
  }
  return { load: get, View };
}

// Views that are not needed at start (they bring CodeMirror and more) load on first use, or
// in idle time right after the start, so the first switch does not wait either.
const sessions = preloadable(() => import("@/views/SessionsView").then((m) => m.SessionsView));
const loadSettings = () => import("@/components/settings/SettingsDialog");
const loadExtensions = () => import("@/components/extensions/ExtensionsDialog");
const report = preloadable(() => import("@/views/ReportView").then((m) => m.ReportView));
const SettingsDialog = lazy(loadSettings);
const ExtensionsDialog = lazy(loadExtensions);

function whenIdle(run: () => void) {
  if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 5000 });
  else setTimeout(run, 2000);
}

function preloadViews() {
  whenIdle(() => void Promise.all([sessions.load(), report.load(), loadSettings(), loadExtensions()]).catch(() => {}));
}

type Boot = { state: "starting" } | { state: "up" } | { state: "down"; detail?: string } | { state: "no-tauri" };

export function App({ chatWindow = null }: { chatWindow?: ChatWindowTarget | null }) {
  const [boot, setBoot] = useState<Boot>(() => (isTauri() ? { state: "starting" } : { state: "no-tauri" }));
  const isChat = chatWindow !== null;

  useEffect(() => {
    if (!isTauri()) return;
    const off = rpc.onStatus((up, detail) => {
      setBoot(up ? { state: "up" } : { state: "down", detail });
      if (up && !isChat) preloadViews();
    });
    rpc.start({ manageSidecar: !isChat }).catch((e: unknown) => setBoot({ state: "down", detail: String(e) }));
    return off;
  }, [isChat]);

  // FORGE's own title bar (Windows) is there in every state, also while starting: it carries the window buttons.
  return (
    <div className="flex h-full min-w-0 flex-col">
      {hasTitleBar && <TitleBar mode={boot.state === "up" && !isChat ? "main" : "bare"} />}
      <div className="min-h-0 min-w-0 flex-1">
        <Screen boot={boot} chatWindow={chatWindow} />
      </div>
    </div>
  );
}

function Screen({ boot, chatWindow }: { boot: Boot; chatWindow: ChatWindowTarget | null }) {
  const isChat = chatWindow !== null;
  if (boot.state === "no-tauri") {
    return (
      <Centered>
        <AlertTriangle className="h-6 w-6 text-warning" />
        <div className="text-ui font-semibold">{t.app.desktopOnly}</div>
        <div className="max-w-md text-center text-body text-muted">
          {t.app.needsSidecar} {t.app.startWith} <code className="font-mono">pnpm dev</code> {t.app.inProjectFolder}
        </div>
      </Centered>
    );
  }
  if (boot.state === "starting") return <Starting />;
  if (boot.state === "down") {
    return (
      <Centered>
        <AlertTriangle className="h-6 w-6 text-danger" />
        <div className="text-ui font-semibold">{t.app.sidecarDown}</div>
        {boot.detail && <pre className="max-h-48 max-w-2xl overflow-auto rounded-md bg-surface p-3 font-mono text-small text-muted">{boot.detail}</pre>}
        {isChat ? (
          <div className="max-w-md text-center text-body text-muted">{t.app.restartInMain}</div>
        ) : (
          <>
            <IncompleteInstallHint />
            <Button variant="primary" onClick={() => void rpc.restart()}>
              <RotateCw className="h-3.5 w-3.5" /> {t.app.restart}
            </Button>
          </>
        )}
      </Centered>
    );
  }
  if (chatWindow) return <ChatWindowShell target={chatWindow} />;
  // Chat windows are opened from the main window, so they come after this as well.
  return (
    <StartUpdateGate starting={<Starting />}>
      <Shell />
    </StartUpdateGate>
  );
}

/**
 * Settings and extensions lie over whatever is open. They mount closed in idle time after the start and
 * stay mounted: closing can fade out, and the first look finds them ready. Loaded code alone is not
 * enough for that, `lazy` still suspends on its first render and React then keeps the skeleton for 300 ms.
 */
function WindowHost({ shown, title, onClose, children }: { shown: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const [used, setUsed] = useState(shown);
  if (shown && !used) setUsed(true);
  useEffect(() => whenIdle(() => setUsed(true)), []);
  return used ? (
    <ErrorBoundary>
      <Suspense fallback={shown ? <MenuDialogSkeleton title={title} onClose={onClose} /> : null}>{children}</Suspense>
    </ErrorBoundary>
  ) : null;
}

function Starting() {
  return (
    <Centered>
      <Logo height={53} />
      <div className="flex items-center gap-2 text-body text-muted">
        <Spinner /> {t.app.starting}
      </div>
    </Centered>
  );
}

function Shell() {
  useLanguageSync();
  useDesignSync();
  useGlobalShortcuts();
  useAlwaysOnTop();
  useUiSounds();
  useNarrowFold();
  useEffect(() => {
    void reopenChatWindows();
    void replaceOldSidecar().catch(() => {});
  }, []);
  const view = usePageMorph(useUi((s) => s.view), useUi((s) => s.activeProjectId));
  const settingsOpen = useUi((s) => s.settingsOpen);
  const extensionsOpen = useUi((s) => s.extensionsOpen);
  return (
    <div className="flex h-full min-w-0 flex-col">
      {/* The sidebar lies flat on the window backdrop; only the main area is a panel on it. */}
      <div className={cn("flex min-h-0 min-w-0 flex-1 gap-1.5 px-2 pb-2", hasTitleBar ? "pt-1" : "pt-2")}>
        <ErrorBoundary>
          <Sidebar />
        </ErrorBoundary>
        <main data-shell className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-shell-main">
          <ErrorBoundary>
            <InstallRepairBanner />
          </ErrorBoundary>
          <Views view={view} />
        </main>
      </div>
      <NewProjectDialog />
      <CommandPalette />
      <AppUpdateDialog />
      <SetupWizard />
      <ClaudeLoginDialog />
      <ClaudeLogoutDialog />
      <SyncPrompt />
      <UsageStatsPrompt />
      <DesignPrompt />
      <LowPowerOffer />
      <SupportDialog />
      <AgentReviewDialog />
      <WindowHost shown={settingsOpen} title={t.views.settings.title} onClose={() => useUi.getState().closeSettings()}>
        <SettingsDialog />
      </WindowHost>
      <WindowHost shown={extensionsOpen} title={t.views.extensions.title} onClose={() => useUi.getState().closeExtensions()}>
        <ExtensionsDialog />
      </WindowHost>
      <ImageDialogHost />
      <Toaster />
      <TitleTooltips />
      <ContextMenuHost />
      <TemplateHost />
      <SessionUsageDialogHost />
      <SessionArchiveDialogHost />
      <ProjectGroupDialogs />
      <AgentsOffDialog />
      <RemoteCheckDialog />
      <PushAllDialog />
      <RemoteDialog />
    </div>
  );
}

/** The pages of the sidebar, in the order they are made ready. */
const PAGES: ReadonlyArray<{ id: Exclude<View, "workspace">; Page: ComponentType }> = [
  { id: "home", Page: HomeView },
  { id: "projects", Page: ProjectsView },
  { id: "sessions", Page: sessions.View },
  { id: "report", Page: report.View },
];

/**
 * The main area. The pages of the sidebar stay built while another one shows, asleep (`Activity`: no effects, no
 * queries, no painting), and those not opened yet are built in idle time: a switch only wakes one up. The
 * workspace is too big for that and holds terminals and previews, so it comes and goes.
 */
function Views({ view }: { view: View }) {
  const activeProjectId = useUi((s) => s.activeProjectId);
  const [built, setBuilt] = useState<readonly View[]>([view]);
  if (!built.includes(view)) setBuilt([...built, view]);
  const next = PAGES.find((p) => !built.includes(p.id))?.id;
  useEffect(() => {
    if (!next) return;
    let wanted = true;
    whenIdle(() => {
      if (wanted) startTransition(() => setBuilt((b) => (b.includes(next) ? b : [...b, next])));
    });
    return () => void (wanted = false);
  }, [next]);
  return (
    <>
      {PAGES.filter((p) => built.includes(p.id)).map(({ id, Page }) => (
        <Activity key={id} mode={id === view ? "visible" : "hidden"}>
          <ViewFrame id={id} resetKey={view}>
            <Page />
          </ViewFrame>
        </Activity>
      ))}
      {view === "workspace" && (
        <ViewFrame id="workspace" resetKey={activeProjectId}>
          <WorkspaceView />
        </ViewFrame>
      )}
    </>
  );
}

/** One view; `data-view` is what moves on a switch (page-morph.ts). */
function ViewFrame({ id, resetKey, children }: { id: View; resetKey: unknown; children: ReactNode }) {
  return (
    <div data-view={id} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <ErrorBoundary resetKey={resetKey}>
        <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
      </ErrorBoundary>
    </div>
  );
}

/** Stand-in for a lazy view in the frame of `Page`: header with title and subtitle, then content. */
function PageSkeleton() {
  return (
    <SkeletonRegion label={t.app.loadingView} className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-18 items-center px-7 pb-3 pt-5">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-3 w-80" />
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-7 pb-6 pt-3">
        <Skeleton className="h-9 w-72 rounded-lg" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-2 rounded-xl border border-border bg-surface shadow-sm p-4">
            <Skeleton className="h-3.5 w-48" />
            <Skeleton className="h-2.5 w-3/4" />
            <Skeleton className="h-2.5 w-1/2" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/**
 * Why the sidecar may not run: in an installation without its bundled runtime (an update zip unpacked
 * instead of the installer) node is missing. The shell checks the folder, the sidecar cannot.
 */
function IncompleteInstallHint() {
  const [missing, setMissing] = useState<string[] | null>(null);
  useEffect(() => {
    invoke<{ release: boolean; missing: string[] }>("install_check")
      .then((r) => setMissing(r.release ? r.missing : []))
      .catch(() => setMissing([]));
  }, []);
  if (missing === null)
    return (
      <SkeletonRegion label={t.app.loadingInstallCheck} className="flex justify-center">
        <Skeleton className="h-3.5 w-72" />
      </SkeletonRegion>
    );
  if (!missing.length) return <div className="max-w-md text-center text-body text-muted">{t.app.nodeRequired}</div>;
  return (
    <div className="flex max-w-md flex-col items-center gap-2 text-center text-body text-muted">
      <div>
        {t.app.incomplete(missing.join(", "))}
      </div>
      <Button variant="outline" onClick={() => void openExternal(RELEASES_URL)}>
        <ExternalLink className="h-3.5 w-3.5" /> {t.app.openReleases}
      </Button>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex h-full flex-col items-center justify-center gap-3 p-6">{children}</div>;
}
