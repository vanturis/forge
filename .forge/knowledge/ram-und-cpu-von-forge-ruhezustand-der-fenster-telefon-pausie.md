---
title: "RAM und CPU von FORGE: Ruhezustand der Fenster, Sync ohne Download (resting, remoteSha, lean)"
summary: "Was FORGE im Hintergrund sparsam hält, gemessene Zahlen, wie man gefahrlos misst und welche Regeln neue Funktionen einhalten müssen. Bei Beschwerden über RAM, CPU oder viele Prozesse."
tags: ["performance","sidecar","sync","tauri","windows","stolperfalle"]
updated: "2026-12-27T12:45:43.587Z"
---

## Gemessen (2026-12-23)
- App auf der Startseite, minimiert (Windows, Working Set aller Prozesse): vorher 539 MB, jetzt 219 MB. Der private Speicher sinkt dabei kaum: Windows lagert aus, der Speicher ist für andere Programme frei, aber nicht aufgegeben.
- Sync mit 2.300 Skill-Dateien: ohne Änderung kein Download mehr (vorher beim Besitzer 10,6 MB alle 10 min), RSS 263 auf 163 MB.
- `runtime.probe` startete alle MCP-Server des Nutzers mit: 7 Prozesse und 419 MB, mit `strictMcpConfig` 2 Prozesse und 159 MB.
- Je offener Session ein claude.exe mit rund 200 MB plus deren MCP-Server: meist der größte Posten.

## Regeln
- **Fenster (resting.ts, resting.rs):** minimiert sofort, ohne Fokus nach 60 s. WebView2 merkt das Minimieren nicht selbst, deshalb `SetIsVisible(false)` und `MemoryUsageTargetLevel` Low. In verborgenen Fenstern läuft kein requestAnimationFrame: nichts Wichtiges daran hängen.
- **Chat-Puffer (stores/session-events.ts):** Events nur für Sessions, die ein Chat geöffnet hat (`open`, vor dem Laden der Historie aufrufen). `evict` darf den card-state nicht löschen: dort liegen halb getippte Antworten.
- **project.updated:** Fenster laden nur das genannte Projekt neu. Wer ein Projekt oder einen Worktree entfernt, muss das Event auch für dessen ID senden, sonst bleibt es in der Liste stehen.
- **Sync:** `state.base` ist im Speicher nur `lean` (Digests statt Dateien). Volle Werte über `fullBase()`, nie `state.base` speichern. `remoteSha` nur setzen, wenn nichts offen ist (`failed` leer), sonst wird Fehlgeschlagenes nie wiederholt.
- **Git:** `status` ist ein Prozess statt drei, `projects.list` höchstens 6 gleichzeitig.
- **SQLite:** `synchronous = NORMAL`, bei Stromausfall können die letzten Momente fehlen.
- **IdleClose:** bei knappem RAM nach 10 min. Der Standard von 60 min blieb absichtlich: Wiederaufnehmen baut den Start-Kontext neu und kann den Prompt-Cache (1 h) kosten.

## Gefahrlos messen
Kopie von forge.db mit `FORGE_DATA_DIR` und eigenem `WEBVIEW2_USER_DATA_FOLDER`. Vorher in der Kopie: syncEnabled, updateChecks, usageStats, claudeUpdateOnStart aus, `update_resume` und `auto_continue` leeren, Projektpfade auf Wegwerf-Repos umbiegen. Sonst arbeitet die Kopie an echten Repos, Sessions und am GitHub-Sync. App dafür: `pnpm tauri build --debug --no-bundle`.
