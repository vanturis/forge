---
title: "Updates beim Start: Claude Code, Codex, Antigravity (ClaudeStartUpdateService, updateAll, ClaudeStartUpdateGate)"
summary: "Wie FORGE beim Start Claude Code, Codex und Antigravity von selbst aktualisiert, Session-Starts so lange zurückhält und das Fenster sperrt; lesen vor Änderungen an Start, Session-Start oder Updates."
tags: ["update","sidecar","einstellungen","telefon","stolperfalle"]
updated: "2026-12-23T16:38:02.350Z"
---

# Updates beim Start von FORGE

Wunsch des Besitzers (2026-11-21, verschärft 2026-12-23): Beim Start von FORGE wird immer alles aktualisiert, was es mitbringt: Claude Code, Codex, Antigravity. **Eine Einstellung dafür gibt es bewusst nicht mehr.** Später bleibt für Claude Code der Knopf in der Seitenleiste (`ClaudeUpdateButton` in `UsageCard.tsx`). Zu `claude update` und fremd verwalteten Installationen: Eintrag `claude-code-cli-eigene-vs-homebrew-npm-installation-claude-u`.

## Ablauf
- `app.ts` ruft im Block `if (process.env.FORGE_APP_VERSION)` einmal `claudeStartUpdate.run()` und `providers.updateAll()`, nur wenn kein Auto-Install läuft und `settings.setupDone` gilt.
- Codex und Antigravity (`updateAll` in `provider-service.ts`): `codex update`, `agy update`, im Hintergrund, nur wenn installiert. Das Fenster wartet nicht darauf; `ready()` hält Aufträge und Sessions des Anbieters zurück, bis sein Update durch ist.
- Claude Code: `claude/start-update.ts`. Phasen (`ClaudeStartUpdate` im Protokoll): `idle`, `checking`, `updating`, `failed`, `done`, `skipped`. RPC `claude.startUpdateState`, `claude.resolveStartUpdate { action: "retry" | "skip" }`, Ereignis `claude.startUpdate`.
- Prüfung höchstens `CHECK_LIMIT_MS` (4 s); ohne Netz oder bei Fehler keine Sperre, keine Meldung.
- Fortschritt über `onSetup(payload)` aus dem Emit-Callback der `ClaudeSetupService`. Nach `SKIP_OFFER_MS` (60 s) `skippable`, nach `GIVE_UP_MS` (5 min) gibt der Dienst frei.

## Sperre für Sessions (Sidecar)
- `SessionService.useStartHold(() => claudeStartUpdate.wait())`; `SessionLifecycle` wartet in `start`, `resume` (nur wenn nicht live) und `restartAt`. Damit warten auch Telefon, Auto-Continue und zurückkehrende Agenten.
- `wait()` liefert `null`, wenn nichts sperrt. Nur bei einem Promise awaiten, sonst ändert sich das Timing (Tests zu doppeltem Enter hängen daran).
- Gesperrt nur in `checking` und `updating`. In `failed` dürfen Sessions starten, die Sperre am Bildschirm bleibt bis zur Antwort.
- Fortsetzen nach einem FORGE-Update: `sessions.resumeAfterUpdate(() => updates.holdsResume() || claudeStartUpdate.blocking())`.
- „Ohne Update weiter“ beendet ein laufendes Update nicht.
- Nicht gesperrt: kurze Einmal-Aufrufe der CLI (Probe, Plan-Nutzung, Titel).

## Oberfläche
- `ClaudeStartUpdateGate.tsx`, in `App.tsx` um `Shell` gelegt. Die Shell wird währenddessen nicht gemountet statt überdeckt: Tastenkürzel, Dialoge und Abfragen kämen an einer Überdeckung vorbei.
- Die Sperre darf nie hängen: Fehler der Abfrage oder ein fehlschlagendes `skip` öffnen die App trotzdem (`released`).
- `server-events.ts` unterdrückt die Toasts zu `claude.setup`, solange das Start-Update läuft. Der Sidecar sendet erst `claude.setup`, dann `claude.startUpdate`; Reihenfolge in `app.ts` nicht drehen.
- Telefon `forge_system`: `claude_check`, `claude_update` (neuer Versuch), `claude_start_skip`.

## Stolperfallen
- Ein gepinnter `claudePath` auf eine Homebrew/npm-CLI schlägt bei jedem Start fehl („extern verwaltet“), bis der Pfad geleert ist (Einstellungen, Anbieter). Die Karte weist darauf hin.
- Tests: `test/claude-start-update.test.ts` (Fake-Timer), Sperre in `test/session-service.test.ts` („concurrency and lifecycle“), Telefon in `test/phone-call.test.ts` (braucht `claude.startUpdateState` in `rpcResults`), UI `ClaudeStartUpdateGate.test.tsx` (nach `qc.setQueryData` mit `findBy…` warten).
- Sperrbildschirm ohne Tauri ansehen: Vite-Konfiguration unter `apps/desktop/node_modules/.cache/` mit `/preview.html`, die `__TAURI_INTERNALS__` setzt und die drei RPCs selbst beantwortet.
