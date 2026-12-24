import { byPlatform } from "@/lib/platform";

/** German texts (app). Source of the keys: the English file is typed against this one. */
export const app = {
  desktopOnly: "FORGE läuft nur als Desktop-App.",
  needsSidecar: "Die Oberfläche braucht den lokalen Hintergrunddienst.",
  startWith: "Starte sie mit",
  inProjectFolder: "im Projektordner.",
  starting: "FORGE startet …",
  sidecarDown: "Der FORGE-Hintergrunddienst läuft nicht.",
  restartInMain: "Starte ihn im FORGE-Hauptfenster neu. Dieses Fenster verbindet sich danach von selbst.",
  restart: "Neu starten",
  loadingView: "Lädt Ansicht",
  loadingInstallCheck: "Lädt Installationsprüfung",
  nodeRequired: "Voraussetzung ist Node.js ab Version 22.13 im PATH.",
  incomplete: (missing: string) =>
    `FORGE ist nicht vollständig installiert, es fehlt: ${missing}. Installiere FORGE ${byPlatform({ windows: "mit der vollständigen setup.exe von der Release-Seite, nicht mit dem Update-Zip", macos: "neu mit der .dmg von der Release-Seite", linux: "neu mit dem AppImage oder .deb-Paket von der Release-Seite" })}.`,
  openReleases: "Release-Seite öffnen",
  startUpdate: {
    running: "KI-Programme werden aktualisiert",
    allCurrent: "Alle KI-Programme sind aktuell",
    done: "Updates abgeschlossen",
    failed: "Ein Update ist fehlgeschlagen",
    phase: { checking: "Wird geprüft", current: "Aktuell", updating: "Wird aktualisiert", updated: "Aktualisiert", failed: "Fehlgeschlagen", unknown: "Nicht geprüft", skipped: "Übersprungen" },
    note: {
      checking: "Sucht nach einer neuen Version",
      current: "Neueste Version installiert",
      updating: "Neue Version wird installiert",
      updated: "Neue Version installiert",
      failed: "",
      unknown: "Keine Antwort, die installierte Version bleibt",
      skipped: "Die installierte Version bleibt vorerst",
    },
    versions: (installed: string, latest: string) => `Von Version ${installed} auf ${latest}`,
    hint: "Danach geht es von selbst weiter.",
    opening: "FORGE wird geöffnet.",
    slow: "Das dauert länger als üblich. Du kannst ohne die Updates weitermachen, sie laufen dann im Hintergrund zu Ende.",
    unknownReason: "Der Grund ist nicht bekannt.",
    retry: "Erneut versuchen",
    skip: "Ohne Update weiter",
    settingHint: "Bleibt es dabei, zeigt der Pfad des Programms vielleicht auf eine fremd installierte Fassung. Er steht in den Einstellungen unter Anbieter.",
  },
};
