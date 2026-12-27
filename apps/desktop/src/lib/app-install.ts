import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import type { QueryClient } from "@tanstack/react-query";
import type { AppInstallState, AppUpdateState, Session } from "@forge/protocol";
import { isDictating } from "@/stores/dictation";
import { toast } from "@/stores/toast";
import { openChatWindow, useChatWindows } from "./chat-windows";
import { pickInstallerFile } from "./native";
import { isWindows } from "./platform";
import { call, keys } from "./queries";
import { errorMessage, rpc } from "./rpc";
import { isBusy } from "./working";
import { t } from "@/i18n";

/** Chat windows open at the restart for an update; the main window of the new FORGE opens them again. */
const REOPEN_KEY = "forge.reopenChatWindows";
/** Same bound as the sidecar's marks: a FORGE started much later by hand opens nothing. */
const REOPEN_MAX_AGE_MS = 30 * 60_000;

/**
 * Only the Windows build ships its runtime with a full installer (setup.exe) that FORGE can run itself.
 * On macOS and Linux the .dmg, AppImage or .deb is installed by hand, so the repair banner, the settings
 * card and the palette entries stay away there.
 */
export const supportsFullInstall = isWindows;

declare const __FORGE_PROTOCOL__: string;

/** How often a waiting update looks whether the sessions are done. */
export const IDLE_POLL_MS = 3_000;
/** Quiet this many looks in a row: between two turns a session is idle for a moment. */
const IDLE_POLLS = 3;

/**
 * One installation at a time, whether started by a click, the palette or a session.
 * waiting: the update is downloaded and installs once no session works any more.
 * oldSidecar: the window is updated already, the background service goes on until its sessions are done.
 */
export const useInstall = create<{ installing: boolean; waiting: boolean; oldSidecar: boolean }>(() => ({ installing: false, waiting: false, oldSidecar: false }));

/** A session keeps working through a restart: in a turn, waiting for the user, or with background work. */
export function isWorkingSession(s: Pick<Session, "status" | "background" | "subagents">): boolean {
  return isBusy(s.status) || s.status === "stopping" || s.background.length > 0 || s.subagents.length > 0;
}

/** What happens to the sessions on the restart, for the update dialog and the toast. keep: nothing at work is stopped. */
export function sessionsNote(sessions: number, working: number, keep = false): string | null {
  if (keep && working) return working === 1 ? t.lib.install.oneKeeps : t.lib.install.manyKeep(working);
  if (working === 1) return t.lib.install.oneWorking;
  if (working > 1) return t.lib.install.manyWorking(working);
  if (sessions > 0) return t.lib.install.openStay(sessions);
  return null;
}

/**
 * Downloads the update if needed and installs it without stopping work: with sessions at work either only
 * the window restarts and the background service goes on, or the update waits until they are done. now:
 * restarts right away, the sessions pause and continue after that.
 */
export function installUpdate(qc: QueryClient, { now = false }: { now?: boolean } = {}) {
  return runInstaller(
    async () => {
      let s = qc.getQueryData<AppUpdateState>(keys.appUpdate);
      if (s?.phase !== "ready") {
        s = await call("app.downloadUpdate", {});
        qc.setQueryData(keys.appUpdate, s);
      }
      if (s.phase !== "ready" || !s.installerPath) throw new Error(s.message ?? t.lib.install.installerNotReady);
      return s.installerPath;
    },
    { busy: t.lib.install.updateBusy, failed: t.lib.install.updateFailed },
    now,
  );
}

/**
 * Installs FORGE fully with the full installer for the runtime this version needs (an incomplete
 * installation). Same way as an update: download, note the sessions, the shell runs the installer.
 */
export function installFull(qc: QueryClient) {
  return runInstaller(
    async () => {
      let s = qc.getQueryData<AppInstallState>(keys.appInstall);
      if (s?.phase !== "ready") {
        if (!s?.installer) {
          s = await call("app.checkInstall", {});
          qc.setQueryData(keys.appInstall, s);
          if (s.complete) throw new Error(t.lib.install.alreadyComplete);
          if (!s.installer) throw new Error(s.message ?? t.lib.install.noInstaller);
        }
        if (s.phase !== "ready") {
          s = await call("app.downloadFullInstaller", {});
          qc.setQueryData(keys.appInstall, s);
        }
      }
      if (s.phase !== "ready" || !s.installerPath) throw new Error(s.message ?? t.lib.install.installerNotReady);
      return s.installerPath;
    },
    { busy: t.lib.install.fullBusy, failed: t.lib.install.fullFailed },
  );
}

/** "Git fehlt, GitHub CLI fehlt." */
export function problemText(s: AppInstallState): string {
  return `${s.problems.map((p) => p.label).join(", ")}.`;
}

/** Checks the installation again (and looks for the installer), with a toast for the outcome. */
export async function checkInstall(qc: QueryClient) {
  try {
    const next = await call("app.checkInstall", {});
    qc.setQueryData(keys.appInstall, next);
    if (!next.checkable) toast.info(t.lib.install.nothingToCheck, t.lib.install.nothingToCheckBody);
    else if (next.complete) toast.success(t.lib.install.complete, t.lib.install.completeBody);
    else toast.info(t.lib.install.incomplete, problemText(next));
  } catch (e) {
    toast.error(t.lib.install.checkFailed, errorMessage(e));
  }
}

/** A setup.exe the user downloaded by hand: checked by the sidecar, then installed like the found one. */
export async function installFromFile(qc: QueryClient) {
  const path = await pickInstallerFile();
  if (!path) return;
  try {
    qc.setQueryData(keys.appInstall, await call("app.useLocalInstaller", { path }));
  } catch (e) {
    toast.error(t.lib.install.installerNotTaken, errorMessage(e));
    return;
  }
  await installFull(qc);
}

async function runInstaller(fetchInstaller: () => Promise<string>, text: { busy: string; failed: string }, now = true) {
  if (useInstall.getState().installing) return;
  stopWaiting();
  useInstall.setState({ installing: true });
  let prepared = false;
  try {
    const path = await fetchInstaller();
    if (!now) {
      const { working } = await call("app.prepareInstall", { cancel: false, onlyIfIdle: true });
      if (working) {
        rememberChatWindows();
        if (await invoke<boolean>("install_update", { path, keepSessions: true })) return;
        localStorage.removeItem(REOPEN_KEY);
        useInstall.setState({ installing: false, waiting: true });
        toast.info(t.lib.install.waitingTitle, t.lib.install.waiting(working));
        whenIdle(() => runInstaller(fetchInstaller, text, false));
        return;
      }
    }
    const { sessions, working } = await call("app.prepareInstall", { cancel: false });
    prepared = true;
    rememberChatWindows();
    toast.info(text.busy, [t.lib.install.restarting, sessionsNote(sessions, working)].filter(Boolean).join(" "));
    await invoke("install_update", { path, keepSessions: false });
  } catch (e) {
    localStorage.removeItem(REOPEN_KEY);
    if (prepared) void call("app.prepareInstall", { cancel: true }).catch(() => {});
    toast.error(text.failed, errorMessage(e));
    useInstall.setState({ installing: false });
  }
}

let idleTimer: ReturnType<typeof setTimeout> | null = null;

/** Runs once no session works and nobody dictates. */
function whenIdle(run: () => Promise<unknown>) {
  let quiet = 0;
  const look = async () => {
    // A sidecar that does not answer (it restarts just now) is asked again.
    const busy = isDictating() || (await call("app.prepareInstall", { cancel: false, onlyIfIdle: true }).then((r) => r.working > 0, () => true));
    if (idleTimer !== timer) return;
    quiet = busy ? 0 : quiet + 1;
    if (quiet >= IDLE_POLLS) {
      idleTimer = null;
      await run();
    } else next();
  };
  let timer: ReturnType<typeof setTimeout>;
  const next = () => {
    timer = setTimeout(() => void look(), IDLE_POLL_MS);
    idleTimer = timer;
  };
  next();
}

function stopWaiting() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = null;
  useInstall.setState({ waiting: false });
}

/** The update is not installed after all; the offer stays. */
export function cancelWaiting() {
  stopWaiting();
  void call("app.prepareInstall", { cancel: true }).catch(() => {});
}

/**
 * After an update during which the sessions went on, the background service is still the old one. It is
 * replaced as soon as nothing works any more; at once if it does not speak this window's protocol.
 */
export async function replaceOldSidecar() {
  const info = await invoke<{ outdated: boolean; protocol: string } | null>("sidecar_info");
  if (!info?.outdated) return;
  const replace = async () => {
    await call("app.prepareInstall", { cancel: false });
    await rpc.replaceSidecar();
    useInstall.setState({ oldSidecar: false });
  };
  if (info.protocol !== __FORGE_PROTOCOL__) return replace();
  useInstall.setState({ oldSidecar: true });
  whenIdle(replace);
}

function rememberChatWindows() {
  const { sessions, pinned } = useChatWindows.getState();
  if (sessions.length) localStorage.setItem(REOPEN_KEY, JSON.stringify({ at: Date.now(), sessions, pinned }));
  else localStorage.removeItem(REOPEN_KEY);
}

/** Main window after the start: the chat windows of the last restart for an update come back. */
export async function reopenChatWindows() {
  const raw = localStorage.getItem(REOPEN_KEY);
  if (!raw) return;
  localStorage.removeItem(REOPEN_KEY);
  let saved: { at?: unknown; sessions?: unknown; pinned?: unknown };
  try {
    saved = JSON.parse(raw) as typeof saved;
  } catch {
    return;
  }
  if (typeof saved.at !== "number" || Date.now() - saved.at > REOPEN_MAX_AGE_MS || !Array.isArray(saved.sessions)) return;
  for (const id of saved.sessions) {
    if (typeof id !== "string") continue;
    try {
      const s = await call("sessions.get", { sessionId: id });
      await openChatWindow(s.projectId, s.id, s.title, { pinned: Array.isArray(saved.pinned) && saved.pinned.includes(id) });
    } catch {
      // Deleted meanwhile: nothing to show.
    }
  }
}
