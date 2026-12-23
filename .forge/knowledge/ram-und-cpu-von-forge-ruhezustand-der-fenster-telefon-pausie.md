---
title: "RAM und CPU von FORGE: Ruhezustand der Fenster, Telefon pausiert, Sync ohne Download (resting, paused, remoteSha, lean)"
summary: "Was FORGE im Hintergrund sparsam hält, gemessene Zahlen, wie man gefahrlos misst und welche Regeln neue Funktionen einhalten müssen. Bei Beschwerden über RAM, CPU oder viele Prozesse."
tags: ["performance","telefon","sidecar","sync","tauri","windows","stolperfalle"]
updated: "2026-12-23T07:41:28.606Z"
---

Stand 2026-12-23.

## Gemessen
- App auf der Startseite, minimiert (Windows, Summe aller Prozesse, Working Set): vorher 539 MB, jetzt 219 MB. Der private Speicher sinkt dabei kaum (379 zu 412 MB): Windows lagert aus, der Speicher ist für andere Programme frei, aber nicht aufgegeben.
- Sync-Bench mit 2.300 Skill-Dateien (7 MB): Prüfung pro Minute 347 auf 150 ms CPU, Sync ohne Änderung 432 auf 140 ms und kein Download mehr (vorher 7 MB, beim Besitzer 10,6 MB alle 10 min), RSS 263 auf 163 MB.
- `runtime.probe` startete alle MCP-Server des Nutzers mit: 7 Prozesse/419 MB, mit `strictMcpConfig` 2 Prozesse/159 MB, gleiche Modelle, Agenten und Befehle.
- Pro offener Session ein claude.exe mit ca. 200 MB plus deren MCP-Server: das ist meist der größte Posten.
- Verwaiste Prozesse nach dem Ende einer CLI-Abfrage ließen sich mit 2.1.x nicht nachstellen (0 übrig nach 1 s).

## Regeln
- **Fenster (resting.ts, resting.rs):** minimiert sofort, ohne Fokus nach 60 s. WebView2 merkt das Minimieren nicht selbst, deshalb `SetIsVisible(false)` und `MemoryUsageTargetLevel` Low. In verborgenen Fenstern läuft kein requestAnimationFrame: nichts Wichtiges daran hängen.
- **Chat-Puffer (stores/session-events.ts):** Events nur für Sessions, die ein Chat geöffnet hat (`open`, vor dem Laden der Historie aufrufen). Für andere behält `applyBackground` nur den Text der laufenden Nachricht. `evict` darf den card-state nicht löschen: dort liegen halb getippte Antworten.
- **project.updated:** Fenster laden nur das genannte Projekt neu. Wer ein Projekt oder einen Worktree entfernt, muss das Event auch für dessen ID senden, sonst bleibt es in der Liste stehen.
- **Telefon:** nach 5 min ohne Anlage Zustand `paused` (Sockets zu, Tischtelefon-Server zu, außer es antwortet), ein Versuch alle 15 min oder wenn der Nutzer zurückkommt (`userReturned` über app.presence). `connect("retry")` behält `failingSince`, sonst käme die Pause nie.
- **Sync:** `state.base` ist im Speicher nur `lean` (Digests statt Claude-Dateien). Volle Werte über `fullBase()`, nie `state.base` speichern. `remoteSha` nur setzen, wenn nichts offen ist (`failed` leer), sonst wird Fehlgeschlagenes nie wiederholt.
- **Git:** `status` ist ein Prozess statt drei (Remote gemerkt über Zeitstempel von .git/config), `projects.list` höchstens 6 gleichzeitig.
- **SQLite:** `synchronous = NORMAL`, bei Stromausfall können die letzten Momente fehlen.
- **IdleClose:** bei knappem RAM (unter 10 % oder 1 GB, nicht macOS) nach 10 min. Der Standard von 60 min blieb absichtlich: Wiederaufnehmen baut den Start-Kontext neu und kann den Prompt-Cache (1 h) kosten.

## Gefahrlos messen
Kopie von forge.db mit `FORGE_DATA_DIR` und eigenem `WEBVIEW2_USER_DATA_FOLDER`. Vorher in der Kopie: syncEnabled, updateChecks, usageStats, learnTemplates, claudeUpdateOnStart aus, `phone` leeren, `update_resume` und `auto_continue` leeren, Projektpfade auf Wegwerf-Repos umbiegen. Sonst arbeitet die Kopie an echten Repos, Sessions und am GitHub-Sync. App dafür: `pnpm tauri build --debug --no-bundle`.
