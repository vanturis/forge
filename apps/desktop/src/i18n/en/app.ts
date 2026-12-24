import type { app as De } from "../de/app";
import { byPlatform } from "@/lib/platform";

export const app: typeof De = {
  desktopOnly: "FORGE only runs as a desktop app.",
  needsSidecar: "The interface needs the local background service.",
  startWith: "Start it with",
  inProjectFolder: "in the project folder.",
  starting: "FORGE is starting …",
  sidecarDown: "The FORGE background service is not running.",
  restartInMain: "Restart it in the FORGE main window. This window then reconnects on its own.",
  restart: "Restart",
  loadingView: "Loading view",
  loadingInstallCheck: "Loading installation check",
  nodeRequired: "Requires Node.js 22.13 or later in the PATH.",
  incomplete: (missing) =>
    `FORGE is not completely installed, missing: ${missing}. Install FORGE ${byPlatform({ windows: "with the full setup.exe from the release page, not with the update zip", macos: "again with the .dmg from the release page", linux: "again with the AppImage or .deb package from the release page" })}.`,
  openReleases: "Open release page",
  startUpdate: {
    running: "Updating the AI programs",
    allCurrent: "All AI programs are up to date",
    done: "Updates finished",
    failed: "An update failed",
    phase: { checking: "Checking", current: "Up to date", updating: "Updating", updated: "Updated", failed: "Failed", unknown: "Not checked", skipped: "Skipped" },
    note: {
      checking: "Looking for a new version",
      current: "Newest version installed",
      updating: "Installing the new version",
      updated: "New version installed",
      failed: "",
      unknown: "No answer, the installed version stays",
      skipped: "The installed version stays for now",
    },
    versions: (installed, latest) => `From version ${installed} to ${latest}`,
    hint: "FORGE goes on by itself afterwards.",
    opening: "Opening FORGE.",
    slow: "This takes longer than usual. You can go on without the updates, they then finish in the background.",
    unknownReason: "The reason is not known.",
    retry: "Try again",
    skip: "Go on without update",
    settingHint: "If it stays like this, the program's path may point to a copy installed by something else. You find it in the settings under Providers.",
  },
};
