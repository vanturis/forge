---
title: "Claude Code und Agent SDK aktuell halten: Neuerungen prüfen und einbauen (Dependabot, Changelog, MCP-Rückfragen, Probe)"
summary: "Wie FORGE Claude-Code-Neuerungen nachzieht, was zuletzt geprüft und eingebaut wurde (Stand 2.1.337), was bewusst fehlt oder nicht geht, offene Ideen (u. a. Auto Mode), wie MCP-Rückfragen laufen und wie man neue Optionen mit der echten CLI prüft."
tags: ["sdk","update","sidecar","konvention","telefon"]
updated: "2026-12-07T15:58:35.642Z"
---

Wunsch des Besitzers (2026-11-02, bekräftigt 2026-11-15 und 2026-12-07): FORGE soll immer auf dem neuesten Stand von Claude Code sein und gute Funktionen vereinfacht zeigen.

## Stand
Geprüft bis Claude Code 2.1.337 / Agent SDK 0.3.337 (2026-12-07), eingebunden ist SDK 0.3.337. Dabei angepasst: `setPermissionMode` liefert seit 0.3.332 `{ mode } | undefined` statt `void` (Wrapper in `claude/runtime.ts`); `HOOK_EVENTS` in `config/claude-config.ts` kommt jetzt direkt aus dem SDK-Export `HOOK_EVENTS` (vorher eigene Liste mit 22 von 35 Events, der Hook-Editor lehnte z. B. `Interrupt`, `PreSkillShellCommand`, `PostToolBatch` ab).

## Ablauf bei neuen Versionen
- `.github/dependabot.yml` öffnet wöchentlich einen PR gegen `dev`, nur für `@anthropic-ai/claude-agent-sdk`. Nach dem Update `pnpm notices` nicht vergessen. Einfacher als den PR zu nehmen: `pnpm add @anthropic-ai/claude-agent-sdk@<neu> --save-exact` in `packages/sidecar`, `pnpm typecheck`, Tests.
- FORGE startet die CLI selbst (`pathToClaudeCodeExecutable`), CLI-Fehlerbehebungen und neue Modelle kommen also ohne SDK-Update. Neue Optionen und Typen brauchen das SDK.
- Changelogs: `raw.githubusercontent.com/anthropics/claude-code/refs/heads/main/CHANGELOG.md` und `.../claude-agent-sdk-typescript/main/CHANGELOG.md`. Die CLI-Datei ist über 1,5 MB groß (11 Versionen ≈ 1900 Zeilen): mit curl holen, `grep -n '^## '`, abschnittsweise lesen, am besten von einem Subagenten filtern lassen. Das SDK-Changelog ist kurz und nennt Breaking Changes zuerst lesen.
- Viele Meldungstypen gibt es im SDK schon länger, ohne dass FORGE sie auswertet: `grep` der Typ- und `subtype`-Namen gegen `normalize.ts` und `sessions/stream.ts`.
- Neue Optionen zuerst mit der echten CLI prüfen: kleines Skript im Temp-Ordner mit `query()` aus `packages/sidecar/node_modules/@anthropic-ai/claude-agent-sdk/sdk.mjs` (per `pathToFileURL` importieren), `model: "haiku"`, `settingSources: []`, `persistSession: false`, `pathToClaudeCodeExecutable` (Windows: `~/.local/bin/claude`). Für mehrere Durchläufe einen async-Generator als `prompt`. Die CLI unter `/opt/homebrew/bin` kann älter sein als die von FORGE.
- API-Fehler provozieren: lokaler HTTP-Server, der mit 529 und `{"type":"error","error":{"type":"overloaded_error"}}` antwortet, `ANTHROPIC_BASE_URL=http://127.0.0.1:<port>` im `env` der Probe.
- E2E: `pnpm vitest run -c vitest.e2e.config.ts -t "..."` in `packages/sidecar` (echte CLI, Haiku). Die Tests bauen aufeinander auf: „imports the project“, „starts a real session“ und „shows the real git status“ immer mitnehmen (sonst „not a valid object name: 'main'“); „plan mode in Autonomous“ braucht „answers a question from Claude“ davor (setzt das Profil Autonom). Bewährte Auswahl: `-t "imports the project|starts a real session|shows the real git status|Autonomous \(bypassPermissions\)|switches a running session|answers a question from Claude|plan mode in Autonomous|stops a running turn"`. Der Test „diagnostics“ erwartet ein `five_hour`-Fenster und schlägt mit einem Ultra-Konto fehl.
- Unit-Tests unter Windows: bei der ganzen Suite scheitern gelegentlich `full-install`, `preview`, `removal` mit EPERM auf Temp-Ordnern oder Timeouts; einzeln laufen sie grün.

## Offene Ideen (Stand 2026-12-07, dem Besitzer vorgeschlagen, nicht gebaut, nicht mit der CLI erprobt)
- **Auto Mode** (`permissionMode: "auto"`, im SDK neben `dontAsk`): Klassifizierer entscheidet statt Rückfrage. FORGE kennt nur default/acceptEdits/plan/bypassPermissions (`protocol/src/models.ts`). Zu beachten beim Einbau: seit 2.1.337 endet ein Durchlauf mit `is_error: true`, wenn Auto Mode eine Aktion nicht prüfen konnte (`CLAUDE_CODE_DISABLE_UNCHECKED_ACTIONS_ERROR=1` schaltet ab, `permission_denials[].auto_mode_unchecked`); vom Menschen getippte Nachrichten mit `origin: { kind: 'human' }`, FORGEs eigene (`source: "auto"`, Agenten-Rückmeldungen, Hinweise) mit `isSynthetic: true` senden (`userMessage()` in `runtime.ts` setzt beides bisher nicht).
- Auto-Compact bei 1M-Modellen schon bei ca. 400K (2.1.334, schrittweise). Volles Fenster per `modelSettings.<modell>.autoCompactWindow`; evtl. als Einstellung anbieten.
- `task_notification`: `duration_ms` bei Shell-Befehlen, `reason: "unfinished_at_resume"` für Aufgaben, die ein früherer Prozess offen ließ.
- `get_usage`: `utilization_precise` (eine Nachkommastelle).
- `BASH_DEFAULT_BACKGROUND_TIMEOUT_MS` für lange Hintergrund-Shells.
- Hook-Event `Interrupt` (wer abgebrochen hat), `PreSkillShellCommand`.
- Skills von MCP-Servern (beta, `server:skill`): ob der In-Process-Server `forge` so Skills liefern kann, ist offen.
- Nach Erstinstallation eines Plugins `reloadPlugins` aufrufen (2.1.335: beim ersten Headless-Start geladene Plugins wirken evtl. erst danach).
- Älter: `listSubagents`/`getSubagentMessages` (seit 0.3.333 ohne Verlust bei parallelen Werkzeugen), `prewarm()`/`SpareProcess.claim()`, Karten für Workflow und `ProposeSkills`, `fastMode` (Abrechnung im Abo ungeklärt), `side_question` (`/btw`), `taskBudget`.

## Verhaltensänderungen, die FORGE betreffen können (2.1.327–2.1.337)
- 2.1.333: SDK-Sessions beenden Hintergrund-Befehle, Monitore und Wecker, wenn der Host weg ist; stream-json sendet `keep_alive`-Zeilen (normalize verwirft sie). Abschalten: `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0`.
- 2.1.333: Nach einer Compaction hängt die CLI hochgeladene Dateien nicht mehr an; Claude muss sie neu lesen (Uploads-Ordner über `readDirs` erreichbar halten).
- 2.1.327: `ExitWorktree` fragt vor dem Löschen eines Worktrees mit ungesicherter Arbeit nach (zusätzliche `canUseTool`-Anfrage).
- 0.3.333: `mcpServersDelivery` standardmäßig `'initialize'`: braucht CLI ab 2.1.326. 0.3.327: Hook-Optionen müssen Arrays sein (FORGE erfüllt das); `createSdkMcpServer` in `agents[].mcpServers` wird ignoriert (FORGE nutzt Top-Level `mcpServers`).

## Eingebaut am 2026-11-17: Live-Status des Durchlaufs
Alles flüchtig an `LiveSession`, ausgeliefert über `Session` (`core.toSession`), Auswertung in `sessions/stream.ts`.
- `system/api_retry` → `Session.retry` (attempt zählt den kommenden Versuch). Gelöscht bei nächster `assistant`-Meldung, `message_start` oder `result`. Anzeige im `WorkingIndicator` (`retryText`), Telefon in `details`.
- `system/thinking_tokens` → `Session.thinkingTokens` (Summe des Durchlaufs über `estimated_tokens_delta`, inkl. Subagenten) und `Session.thinking`. Kommt nur während eines Denkblocks, ca. 1×/s, erst ab ca. 50 Tokens. Die Summe bleibt stehen, `content_block_stop`/`message_start`/`message_stop` beenden nur `thinking`; `api_retry` zieht den Block des gescheiterten Versuchs ab.
- `system/session_state_changed` (nur mit `CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS=1`, setzt FORGE immer). `running` beim Prompt, `idle` nach dem `result`; mit Hintergrund-Subagent bleibt die CLI auf `running`. Darum kein Ersatz für `JobWatcher`. FORGE nutzt nur `running` bei idle → `turns.markRunning`, und `idle` ohne `result` → zurück auf idle.
- `system/status` mit `status: "requesting"` vor jeder API-Anfrage: undokumentiert, nicht ausgewertet.

## Eingebaut in der Runde 2.1.317 bis 2.1.325
- `supersedes`/`retracted_message_uuids` → `messages.superseded` (über die SDK-`uuid`, weil sich mehrere Meldungen eine API-`message.id` teilen).
- `promptSuggestions` / `prompt_suggestion` → Platzhalter im Composer (Einstellung, Standard an).
- `credential_expires_at` → Schlüssel `loginExpiry` in `settings`, `PlanUsage.loginExpiresAt`, Warnung ab 10 Tagen.
- Ereignisse `cli.notice`, `model.refusal`, `writes.lost`, `memory.recall`, `goal`.
- `onFailure: "block"` am PreToolUse-Guard (CLI vor 2.1.317 → „Claude Code zu alt“).
- `reloadPlugins` mit `refuseIfBusy` (`live.reloadPending`).
- Projekt-Tag `no-prompts` → `denyInsteadOfPrompting` (nicht im Planmodus, AskUserQuestion/ExitPlanMode fehlen dann).
- Einstellung `autoBackgroundTasks` → `CLAUDE_AUTO_BACKGROUND_TASKS=1` (Standard aus, ändert die Turn-Abfolge).
- Früher (bis 2.1.316): `subagentEffort`, `idleCompaction`, Tag `project-files-only`, `PlanUsage.advice`, `mcpShares`, übersprungene Fragen, Karten für ReportFindings, Cron und Wecker.

## Geht nicht oder bewusst nicht eingebaut
- Code Mode: nur im interaktiven Terminal, nicht mit dem SDK.
- `tool_use_summary` kam in Proben nicht an; `tool_progress` (auch Hook-Herzschlag) wertet FORGE nicht aus; `wakeup_source` fehlt im Node-SDK-Stream.
- Cache-Aufteilung 5 min / 1 h, `permission_policy` je MCP-Werkzeug, `matchDeniedModels`, `machinePolicy`, Gateway, Mods, Self-hosted Runner, OpenTelemetry, Sandbox, `mcpServersDelivery`: ohne Nutzen für FORGE.
- Offen zu beobachten: Seit 2.1.325 fragen lesende Git-Befehle in Repos außerhalb des Arbeitsordners nach (Blick in Agenten-Worktrees ungetestet).

## MCP-Rückfragen (Elicitation)
Ohne `onElicitation` lehnt die CLI Rückfragen von MCP-Servern ab. FORGE führt sie als Freigabe mit `toolName = ELICITATION_TOOL` (`packages/protocol/src/elicitation.ts`, `ApprovalGate.elicit`): Status, Benachrichtigung, Telefon (`respond`) und Tagesbericht ohne zweiten Weg. Antworten absichtlich nicht im Verlauf (`updatedInput.content`). Adressen nur http/https (`elicitationUrl`); Browser-Anmeldung lässt sich am Telefon nur ablehnen.

## Stolperfalle: Git-Version auf dem Mac
Apple Git 2.39: `git merge-tree --merge-base` erst ab 2.40. Neue Git-Aufrufe dürfen nichts über 2.38 voraussetzen.

## Desktop-Komponenten ohne Tauri ansehen
Temporäre Seite setzt `window.__TAURI_INTERNALS__` (`invoke`, `transformCallback`) und beantwortet `sidecar_send` mit festen Daten als `sidecar://messages`-Ereignis, danach `rpc.start({ manageSidecar: false })`. Für eine einzelne Komponente reicht eine temporäre HTML-Datei mit eigenem Einstieg (Komponente mit festen Props, `./styles.css`, `paintStoredDesign()`), `pnpm exec vite --port 1466 --strictPort` in `apps/desktop`, dann `preview_interact`. Erster Aufruf über 20 s. Danach Dateien löschen, Vite beenden.
