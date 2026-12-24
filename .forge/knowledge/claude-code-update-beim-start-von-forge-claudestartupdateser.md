---
title: "Updates beim Start: ein Ablauf für alle KI-Programme (StartUpdateService, UpdateTarget, StartUpdateGate)"
summary: "Wie FORGE beim Start Claude Code, Codex, Antigravity und jeden weiteren Anbieter gleich aktualisiert, Session-Starts je Programm zurückhält und das Ergebnis zeigt; lesen vor Änderungen an Start, Session-Start oder Updates."
tags: ["update","sidecar","einstellungen","telefon","stolperfalle"]
updated: "2026-12-24T14:50:14.764Z"
---

# Updates beim Start von FORGE

Wunsch des Besitzers (2026-11-21, 2026-12-23, 2026-12-24): Beim Start wird alles aktualisiert, **eine Einstellung dafür gibt es bewusst nicht**. Der Startbildschirm zeigt kurz **alle** Programme mit Ergebnis, auch „Aktuell“. Der Ablauf ist für jeden Anbieter derselbe. Claude Code hat zusätzlich den Knopf in der Seitenleiste (`ClaudeUpdateButton`).

## Ablauf (`packages/sidecar/src/agents/start-update.ts`)
- Ein Programm bringt nur ein `UpdateTarget` mit (`present`, `required`, `check`, `update`, `updated`). Claude steht in `app.ts` (`claudeSetup.updateToEnd`), alle anderen kommen aus `ProviderService.updateTarget(id)`, also von selbst über `PROVIDER_IDS`.
- `check()` liefert `available: null`, wenn das Programm es nicht sagen kann: Dann läuft sein Updater direkt (`agy update` braucht 0,7 s, wenn nichts zu tun ist). Codex sagt es über `codex doctor --json` (`updates.status`, Feld `latest` im Adapter). Gemessen: alle drei zusammen unter 1 s.
- **Fehlschlagen kann nur ein Update, von dem feststeht, dass es da ist.** Ohne Netz heißt es `unknown`, und FORGE öffnet. Sonst stünde man offline bei jedem Start vor einer Frage.
- `failed` hält das Fenster nur bei benutzten Programmen an (`required`).
- Zeiten: Prüfung 4 s, „Ohne Update weiter“ nach 60 s, Freigabe von selbst nach 5 min.
- RPC `startUpdate.state`, `startUpdate.resolve`, Ereignis `startUpdate.changed`. Telefon `forge_system`: `programs_check`, `programs_retry`, `programs_skip`.

## Sperre für Sessions
- `startUpdate.wait(agent)`: Eine Session wartet nur auf **ihr** Programm. `null`, wenn nichts sperrt; nur bei einem Promise awaiten (Tests zu doppeltem Enter hängen am Timing).
- `ProviderService.useStartHold` hält Aufträge und Nutzungsabfragen zurück.
- „Ohne Update weiter“ beendet ein laufendes Update nicht, auch das Beenden von FORGE nicht: Ein halb ersetztes Programm startet nicht mehr.

## Oberfläche
- `StartUpdateGate.tsx` um `Shell` in `App.tsx`. Die Shell wird nicht gemountet statt überdeckt (Tastenkürzel, Dialoge, Abfragen). Ergebnis bleibt 0,9 s stehen, mit Neuigkeiten 2 s.
- Die Sperre darf nie hängen: Fehler der Abfrage oder ein fehlschlagendes `skip` öffnen die App.
- `server-events.ts` unterdrückt Toasts zu `claude.setup`, solange das Start-Update von Claude läuft.

## Stolperfallen
- Ein gepinnter Pfad auf eine Homebrew/npm-Fassung schlägt bei jedem Start fehl, bis der Pfad geleert ist.
- Tests: `test/start-update.test.ts` (Fake-Timer), `StartUpdateGate.test.tsx` (nach `setQueryData` einen Moment warten: React Query meldet verzögert).
- Bildschirm ohne Tauri ansehen: temporäre HTML-Datei in `apps/desktop` mit `StartUpdateGate` und `qc.setQueryData(keys.startUpdate, …)`.
