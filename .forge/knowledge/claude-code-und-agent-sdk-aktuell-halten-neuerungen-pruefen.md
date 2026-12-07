---
title: "Claude Code und Agent SDK aktuell halten: Neuerungen prüfen und einbauen (Dependabot, Changelog, MCP-Rückfragen, Probe)"
summary: "Wie FORGE Claude-Code-Neuerungen nachzieht, was zuletzt geprüft und eingebaut wurde (Stand 2.1.337: Subagenten-Transkript, Fast Mode, /btw, Workflow-Karte), was bewusst fehlt oder nicht geht (prewarm, taskBudget), offene Ideen (u. a. Auto Mode), MCP-Rückfragen und Probe mit der echten CLI."
tags: ["sdk","update","sidecar","konvention","telefon"]
updated: "2026-12-07T16:32:19.873Z"
---

# Claude Code und Agent SDK aktuell halten: Neuerungen prüfen und einbauen (Dependabot, Changelog, MCP-Rückfragen, Probe)

Wunsch des Besitzers (2026-11-02, bekräftigt 2026-11-15 und 2026-12-07): FORGE soll immer auf dem neuesten Stand von Claude Code sein und gute Funktionen vereinfacht zeigen.

## Stand
Geprüft bis Claude Code 2.1.337 / Agent SDK 0.3.337 (2026-12-07), eingebunden ist SDK 0.3.337. Dabei angepasst: `setPermissionMode` liefert seit 0.3.332 `{ mode } | undefined` statt `void` (Wrapper in `claude/runtime.ts`); `HOOK_EVENTS` in `config/claude-config.ts` kommt jetzt direkt aus dem SDK-Export `HOOK_EVENTS`.

## Ablauf bei neuen Versionen
- `.github/dependabot.yml` öffnet wöchentlich einen PR gegen `dev`, nur für `@anthropic-ai/claude-agent-sdk`. Nach dem Update `pnpm notices` nicht vergessen. Einfacher als den PR zu nehmen: `pnpm add @anthropic-ai/claude-agent-sdk@<neu> --save-exact` in `packages/sidecar`, `pnpm typecheck`, Tests.
- FORGE startet die CLI selbst (`pathToClaudeCodeExecutable`), CLI-Fehlerbehebungen und neue Modelle kommen also ohne SDK-Update. Neue Optionen und Typen brauchen das SDK.
- Changelogs: `raw.githubusercontent.com/anthropics/claude-code/refs/heads/main/CHANGELOG.md` und `.../claude-agent-sdk-typescript/main/CHANGELOG.md`. Die CLI-Datei ist über 1,5 MB groß: mit curl holen, `grep -n '^## '`, abschnittsweise lesen, am besten von einem Subagenten filtern lassen.
- Viele Meldungstypen gibt es im SDK schon länger, ohne dass FORGE sie auswertet: `grep` der Typ- und `subtype`-Namen gegen `normalize.ts` und `sessions/stream.ts`.
- **Methoden, die nicht in `sdk.d.ts` stehen**, gibt es oft trotzdem am Query-Objekt (z. B. `askSideQuestion`, `getTaskOutput`, `generateSessionTitle`, `enableRemoteControl`). Liste: `grep -o "async [a-zA-Z_]*([a-zA-Z_,]*){[^}]\{0,80\}subtype:\"[a-z_]*\"" sdk.mjs`. FORGE ruft sie über ein eigenes Interface mit Laufzeitprüfung auf (Muster in `runtime.ts`).
- Neue Optionen zuerst mit der echten CLI prüfen: Skript im Temp-Ordner mit `query()` aus `packages/sidecar/node_modules/@anthropic-ai/claude-agent-sdk/sdk.mjs` (per `pathToFileURL`), `model: "haiku"`, `settingSources: []`, `persistSession: false`, `pathToClaudeCodeExecutable` (Windows: `~/.local/bin/claude.exe`). Für mehrere Durchläufe einen async-Generator als `prompt` und die Meldungen mit `q.next()` lesen: `break` aus `for await` schließt die Query (danach „Query closed before response received“).
- API-Fehler provozieren: lokaler HTTP-Server, der mit 529 und `{"type":"error","error":{"type":"overloaded_error"}}` antwortet, `ANTHROPIC_BASE_URL=http://127.0.0.1:<port>` im `env` der Probe.
- E2E: `pnpm vitest run -c vitest.e2e.config.ts -t "..."` in `packages/sidecar` (echte CLI, Haiku). „imports the project“, „starts a real session“ und „shows the real git status“ immer mitnehmen; „plan mode in Autonomous“ braucht „answers a question from Claude“ davor. Bewährte Auswahl: `-t "imports the project|starts a real session|shows the real git status|Autonomous \(bypassPermissions\)|switches a running session|answers a question from Claude|plan mode in Autonomous|stops a running turn|files a subagent|side question"`. Der Test „diagnostics“ erwartet ein `five_hour`-Fenster und schlägt mit einem Ultra-Konto fehl.
- Unit-Tests unter Windows: bei der ganzen Suite scheitern gelegentlich `full-install`, `preview`, `removal` mit EPERM oder Timeouts; einzeln laufen sie grün.

## Offene Ideen (Stand 2026-12-07, nicht gebaut)
- **Auto Mode** (`permissionMode: "auto"`): Klassifizierer entscheidet statt Rückfrage. Zu beachten: seit 2.1.337 endet ein Durchlauf mit `is_error: true`, wenn Auto Mode eine Aktion nicht prüfen konnte (`CLAUDE_CODE_DISABLE_UNCHECKED_ACTIONS_ERROR=1`, `permission_denials[].auto_mode_unchecked`); vom Menschen getippte Nachrichten mit `origin: { kind: 'human' }`, FORGEs eigene mit `isSynthetic: true` senden.
- Auto-Compact bei 1M-Modellen schon bei ca. 400K (2.1.334). Volles Fenster per `modelSettings.<modell>.autoCompactWindow`.
- `task_notification`: `duration_ms`, `reason: "unfinished_at_resume"`. `get_usage`: `utilization_precise`. `BASH_DEFAULT_BACKGROUND_TIMEOUT_MS`. Hook-Event `Interrupt`, `PreSkillShellCommand`.
- Skills von MCP-Servern (beta, `server:skill`). Nach Erstinstallation eines Plugins `reloadPlugins` (2.1.335).
- Fast Mode schon für eine neue Session vor dem Start wählen (`sessions.start` kennt ihn nicht; der Schalter erscheint erst an einer laufenden Session).
- Workflow-Karte: Fortschritt aus `task_progress.workflow_progress` (Phasen, Agenten mit `phaseIndex`) wertet FORGE noch nicht aus; die Karte zeigt nur die Phasen aus `meta`.

## Eingebaut am 2026-12-07 (SDK 0.3.337 / CLI 2.1.337)
- **Subagenten-Verlauf aus dem Transkript**: `runtime.subagentHistory` geht `listSubagents` durch und liest je Agent die erste Meldung (`getSubagentMessages(..., { limit: 1 })`); jede Meldung trägt `parent_tool_use_id` = Agent-Aufruf (geprüft, auch bei zwei parallelen Subagenten). `sessions/subagent-history.ts` macht daraus Events mit negativen seq (nie in der DB). RPC `sessions.subagentHistory`; `TaskThread.tsx` lädt nur, wenn der Verlauf keine eigenen Schritte hat, der Subagent nicht läuft und es eine `claudeSessionId` gibt (Skeleton, Hinweis „aus dem Transkript nachgeladen“). Telefon: `background_task` action `steps` (auch fertige Subagenten).
- **Fast Mode je Session**: Spalte `sessions.fast_mode` (Migration am Ende von `MIGRATIONS`), Start mit `settings.fastMode: true`, Umschalten mit `applyFlagSettings({ fastMode })`. Stand aus `fast_mode_state`/`fast_mode_disabled_reason` (in `system/init`, jedem `result`, Initialize-Antwort) → flüchtig `Session.fast`. Ohne Opt-in meldet die CLI im SDK `off` mit `sdk_opt_in_required`. `ModelInfo.supportsFastMode` aus `supportedModels()` (Stand: default, opus, fable, Opus 5, Opus 4.8; Haiku/Sonnet nicht). Composer-Knopf (`FastModeButton.tsx`) nur bei unterstütztem Modell, Einschalten mit Bestätigungsdialog, Palette, Telefon `session_settings.fast_mode`.
  - **Abrechnung (code.claude.com/docs/en/fast-mode, gelesen 2026-12-07)**: im Abo (Pro/Max/Ultra/Team/Enterprise) nur über Nutzungsguthaben (Extra Usage), nicht über das Abo-Kontingent, auch wenn davon noch etwas übrig ist; bis 2,5-mal schneller, höherer Tokenpreis. Unterstützt: Fable 5.2, Opus 5.5, Opus 5 (Opus 4.8 seit 2026-11-30 entfernt). Probe mit diesem Konto: init meldet `on`, nach der ersten Anfrage `off` mit `extra_usage_disabled` (Anfrage lief normal weiter).
- **Nebenfrage `/btw`**: `askSideQuestion(question, { signal })` am Query-Objekt (nicht in den Typen) → `{ response, synthetic } | null`. Antwort nach ca. 1 s auch mitten in einem Durchlauf, keine Werkzeuge, nicht im Verlauf (die nächste Hauptfrage weiß nichts davon). Fortschritt kommt als `system/control_request_progress` (nicht ausgewertet). RPC `sessions.sideQuestion` (nur mit laufendem Prozess), im Composer `/btw <Frage>` (eigener Slash-Eintrag, Antwortkarte `SideQuestion.tsx`), Palette, Telefon `side_question`.
- **Karten**: `WorkflowCard.tsx` (Name, Beschreibung, Phasen aus `export const meta`, Lauf-ID/Task-ID/Skriptpfad aus dem Ergebnistext „Workflow launched in background. Task ID: …\nScript file: …\nRun ID: …“, Status über `session.background` und `background.task`-Events). `SkillProposalsCard.tsx` für `propose_skills` (Werkzeugname klein geschrieben; Schema in `sdk-tools.d.ts` `ProposeSkillsInput`).

## Eingebaut am 2026-11-17: Live-Status des Durchlaufs
Alles flüchtig an `LiveSession`, ausgeliefert über `Session` (`core.toSession`), Auswertung in `sessions/stream.ts`.
- `system/api_retry` → `Session.retry`. `system/thinking_tokens` → `Session.thinkingTokens`/`thinking` (Summe des Durchlaufs, ca. 1×/s, erst ab ca. 50 Tokens).
- `system/session_state_changed` (nur mit `CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS=1`): kein Ersatz für `JobWatcher`, mit Hintergrund-Subagent bleibt die CLI auf `running`.

## Eingebaut in der Runde 2.1.317 bis 2.1.325
`supersedes`/`retracted_message_uuids` → `messages.superseded`; `promptSuggestions`; `credential_expires_at` → `loginExpiry`; Ereignisse `cli.notice`, `model.refusal`, `writes.lost`, `memory.recall`, `goal`; `onFailure: "block"` am PreToolUse-Guard; `reloadPlugins` mit `refuseIfBusy`; Tag `no-prompts` → `denyInsteadOfPrompting`; `autoBackgroundTasks`. Früher: `subagentEffort`, `idleCompaction`, Tag `project-files-only`, `PlanUsage.advice`, `mcpShares`, Karten für ReportFindings, Cron und Wecker.

## Geht nicht oder bewusst nicht eingebaut
- **`prewarm()`/`SpareProcess.claim()`** (Alpha), gemessen 2026-12-07 (je 3 Läufe, Haiku): mit `settingSources: []` init 586 → ca. 165 ms, erste Antwort ca. 1,6 → 1,1 s; mit den echten Nutzer-Einstellungen init ca. 1,0 → 0,5 s, erste Antwort ca. 2,1 → 1,5 s. Also gut 0,5 s, aber nicht eingebaut: `ClaimOptions` kennt kein `resume` (FORGE setzt die meisten Sessions fort, nach IdleClose und Neustart immer); fest beim Vorwärmen sind `mcpServers` (FORGEs In-Process-Server mit sessionsgebundenen Werkzeugen), `hooks`, `canUseTool`, `disallowedTools` (je Profil/Tag), `env`, `fallbackModel` ist nicht beanspruchbar; ein Ersatzprozess hält 230 bis 260 MB. Erst sinnvoll, wenn `claim` `resume` kann und FORGEs Rückrufe spät gebunden würden.
- **`taskBudget`** (Alpha, `output_config.task_budget`, Beta-Header `task-budgets-2026-03-13`), geprobt: Minimum 20.000 Tokens je Modell (bei Haiku; die API nannte erst 1024, dann 20.000); zählt den ganzen Kontext mit (Systemprompt allein ca. 22K, ein Budget von 25.000 ließ „nur 2.800 übrig“); läuft über alle Durchläufe eines Prozesses weiter (60.000: 37.827 → 33.186 Rest) und bremst nicht hart: im dritten Durchlauf schrieb Haiku 128K Ausgabe-Tokens. Nur beim Start setzbar. Für lange FORGE-Sessions unbrauchbar.
- `propose_skills` steht in SDK-Sessions (Probe mit `settingSources: []`) nicht in der Werkzeugliste; die Karte ist nach Schema gebaut, mit echter CLI nicht gesehen.
- Code Mode: nur im interaktiven Terminal. `tool_use_summary` kam in Proben nicht an; `tool_progress` wertet FORGE nicht aus; `wakeup_source` fehlt im Node-SDK-Stream.
- Cache-Aufteilung 5 min / 1 h, `permission_policy` je MCP-Werkzeug, `matchDeniedModels`, `machinePolicy`, Gateway, Mods, Self-hosted Runner, OpenTelemetry, Sandbox, `mcpServersDelivery`: ohne Nutzen für FORGE.
- Offen zu beobachten: Seit 2.1.325 fragen lesende Git-Befehle in Repos außerhalb des Arbeitsordners nach.

## Verhaltensänderungen, die FORGE betreffen können (2.1.327–2.1.337)
- 2.1.333: SDK-Sessions beenden Hintergrund-Befehle, Monitore und Wecker, wenn der Host weg ist; `keep_alive`-Zeilen (normalize verwirft sie). Abschalten: `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0`.
- 2.1.333: Nach einer Compaction hängt die CLI hochgeladene Dateien nicht mehr an.
- 2.1.327: `ExitWorktree` fragt vor dem Löschen eines Worktrees mit ungesicherter Arbeit nach.
- 0.3.333: `mcpServersDelivery` standardmäßig `'initialize'` (CLI ab 2.1.326). 0.3.327: Hook-Optionen müssen Arrays sein; `createSdkMcpServer` in `agents[].mcpServers` wird ignoriert.

## MCP-Rückfragen (Elicitation)
Ohne `onElicitation` lehnt die CLI Rückfragen von MCP-Servern ab. FORGE führt sie als Freigabe mit `toolName = ELICITATION_TOOL` (`packages/protocol/src/elicitation.ts`, `ApprovalGate.elicit`). Antworten absichtlich nicht im Verlauf. Adressen nur http/https; Browser-Anmeldung lässt sich am Telefon nur ablehnen.

## Stolperfalle: Git-Version auf dem Mac
Apple Git 2.39: `git merge-tree --merge-base` erst ab 2.40. Neue Git-Aufrufe dürfen nichts über 2.38 voraussetzen.

## Desktop-Komponenten ohne Tauri ansehen
Temporäre HTML-Datei mit eigenem Einstieg (Komponente mit festen Props in `QueryClientProvider` und `TooltipProvider`, Session per `queryClient.setQueryData(keys.session(id), …)`, `./styles.css`, `paintStoredDesign()`), `pnpm exec vite --port <frei> --strictPort` in `apps/desktop`, dann `preview_interact` mit `wait` 8000 ms (erster Aufruf braucht lange). Port 1466 ist oft von einer anderen Session belegt (dort antwortet dann die echte App mit „FORGE only runs as a desktop app“). Danach Dateien löschen, Vite beenden.
