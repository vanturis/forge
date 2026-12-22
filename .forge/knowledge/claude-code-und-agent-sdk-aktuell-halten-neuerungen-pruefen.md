---
title: "Claude Code und Agent SDK aktuell halten: Neuerungen prüfen und einbauen (Dependabot, Changelog, MCP-Rückfragen, Probe)"
summary: "Wie FORGE Claude-Code-Neuerungen nachzieht, Stand 2.1.355 (Opus 5.6, ältere Modelle, askWhenAutoModeCannotCheck), was bewusst fehlt (prewarm, taskBudget, settingsDelivery), offene Ideen, MCP-Rückfragen und Probe mit der echten CLI."
tags: ["sdk","update","sidecar","konvention","telefon"]
updated: "2026-12-22T07:43:33.272Z"
---

Wunsch des Besitzers: FORGE soll immer auf dem neuesten Stand von Claude Code sein und gute Funktionen vereinfacht zeigen.

## Stand
Changelogs gesichtet bis Claude Code 2.1.355 / Agent SDK 0.3.355 (2026-12-22, die CLI-Datei nur gefiltert, nicht Zeile für Zeile), eingebunden ist SDK 0.3.355.

### Runde 2.1.338 bis 2.1.355
- **Opus 5.6 / Sonnet 5.6**: Aliase `opus`/`sonnet` zeigen auf neue Modelle, der Wert bleibt gleich. Neue Modelle erkennt `RuntimeCatalog.noticeModels` deshalb am `resolvedModel` (Einstellung `knownModelIds`; `knownModels` ist das alte Format, steht noch in Migrationen). Vorher meldete FORGE das alte Modell als neu.
- `supportedModels()` liefert abgelöste Modelle mit `overflow: true` (nicht in den Typen) → `ModelInfo.older`, in der Auswahl unter „Ältere Modelle“ (`modelChoices` in `lib/models.ts`).
- Opus 5.6 meldet mit diesem Konto kein `supportsFastMode` (Opus 5.5 und Fable 5.2 schon): Der Fast-Mode-Knopf fehlt dort zu Recht.
- `askWhenAutoModeCannotCheck: true`: Kann Auto Mode nicht prüfen, kommt eine Freigabekarte statt der Ablehnung. Nicht bei `denyPrompts`.
- `rewindFiles`: `skippedLinks`/`skippedForFailedBackup` → `RewindResult.skipped`, Hinweis im Chat.
- Bewusst nicht gesetzt: `settingsDelivery: "initialize"` (braucht CLI 2.1.327; FORGE läuft mit älteren). Eine spätere SDK-Version macht es zum Standard.
- Zu beobachten: Seit 0.3.347 fragen lesende Bash-Befehle mit `$`, Klammern, Zeilenumbrüchen usw. in default/acceptEdits nach, seit 0.3.340 auch `mv`. Das SDK wechselt bald auf `@modelcontextprotocol/server` v2 (FORGE nutzt nur `createSdkMcpServer({ name, tools })` und `tool()`, das bleibt).

## Ablauf bei neuen Versionen
- `.github/dependabot.yml` öffnet wöchentlich einen PR gegen `dev`, nur für das SDK. Einfacher: `pnpm add @anthropic-ai/claude-agent-sdk@<neu> --save-exact` in `packages/sidecar`, `pnpm typecheck`, Tests, `pnpm notices`.
- FORGE startet die CLI selbst (`pathToClaudeCodeExecutable`): CLI-Fehlerbehebungen und neue Modelle kommen ohne SDK-Update, neue Optionen und Typen nicht.
- Changelogs: `raw.githubusercontent.com/anthropics/claude-code/refs/heads/main/CHANGELOG.md` (über 1,7 MB, mit curl holen und filtern) und `.../claude-agent-sdk-typescript/main/CHANGELOG.md`.
- Meldungstypen, die das SDK kennt und FORGE nicht auswertet: `grep` der `subtype`-Namen gegen `normalize.ts` und `sessions/stream.ts`.
- **Methoden, die nicht in `sdk.d.ts` stehen**, gibt es oft trotzdem am Query-Objekt (`askSideQuestion`, `getTaskOutput`, `generateSessionTitle`, `enableRemoteControl`). FORGE ruft sie über ein eigenes Interface mit Laufzeitprüfung auf (Muster in `runtime.ts`).
- Neue Optionen mit der echten CLI prüfen: Skript im Temp-Ordner mit `query()` aus `packages/sidecar/node_modules/@anthropic-ai/claude-agent-sdk/sdk.mjs` (per `pathToFileURL`), `model: "haiku"`, `settingSources: []`, `persistSession: false`, `pathToClaudeCodeExecutable` (Windows: `~/.local/bin/claude.exe`). Modell-Liste ohne Verbrauch: `initializationResult()` ohne Nachricht. Mehrere Durchläufe: async-Generator als `prompt`, Meldungen mit `q.next()` lesen (`break` aus `for await` schließt die Query).
- API-Fehler provozieren: lokaler HTTP-Server mit 529 und `{"type":"error","error":{"type":"overloaded_error"}}`, `ANTHROPIC_BASE_URL` im `env`.
- E2E: `pnpm vitest run -c vitest.e2e.config.ts -t "imports the project|starts a real session|shows the real git status|Autonomous \(bypassPermissions\)|switches a running session|answers a question from Claude|plan mode in Autonomous|stops a running turn|files a subagent|side question"` in `packages/sidecar` (echte CLI, Haiku; die ersten drei immer mitnehmen). „diagnostics“ erwartet ein `five_hour`-Fenster und schlägt mit einem Ultra-Konto fehl.

## Offene Ideen (nicht gebaut)
- `task_notification`: `duration_ms`, `reason: "unfinished_at_resume"`. `get_usage`: `utilization_precise`. `PreSkillShellCommand`.
- Fast Mode schon vor dem Start einer Session wählen.
- Workflow-Karte: Fortschritt aus `task_progress.workflow_progress`.
- Assistant-Meldungen mit `aborted: true` (abgebrochene Verbindung) kennzeichnen.

## Eingebaut, mit Hintergrund
- **Subagenten-Verlauf**: `runtime.subagentHistory` geht `listSubagents` durch und liest je Agent die erste Meldung; `parent_tool_use_id` = Agent-Aufruf. `sessions/subagent-history.ts` macht Events mit negativen seq daraus (nie in der DB).
- **Fast Mode**: Start mit `settings.fastMode`, Umschalten mit `applyFlagSettings`. Stand aus `fast_mode_state`/`fast_mode_disabled_reason`. Abrechnung im Abo nur über Nutzungsguthaben (Extra Usage), nie über das Abo-Kontingent (code.claude.com/docs/en/fast-mode, gelesen 2026-12-07).
- **Nebenfrage `/btw`**: `askSideQuestion` → `{ response, synthetic } | null`, auch mitten im Durchlauf, keine Werkzeuge, nicht im Verlauf.
- **Karten**: `WorkflowCard.tsx` liest `export const meta` und den Ergebnistext; `SkillProposalsCard.tsx` ist nach Schema gebaut, mit echter CLI nicht gesehen.
- **Live-Status** (`sessions/stream.ts`, flüchtig an `LiveSession`): `system/api_retry`, `system/thinking_tokens`. `session_state_changed` ist kein Ersatz für `JobWatcher`: mit Hintergrund-Subagent bleibt die CLI auf `running`.

## Geht nicht oder bewusst nicht eingebaut
- **`prewarm()`/`SpareProcess.claim()`** (gemessen 2026-12-07: gut 0,5 s schneller): `ClaimOptions` kennt kein `resume`; `mcpServers`, `hooks`, `canUseTool`, `disallowedTools`, `env` stehen beim Vorwärmen fest; ein Ersatzprozess hält 230 bis 260 MB.
- **`taskBudget`**: Minimum 20.000 Tokens, zählt den ganzen Kontext, läuft über alle Durchläufe weiter und bremst nicht hart. Für lange Sessions unbrauchbar.
- `prompt`-Extras ohne Nutzen für FORGE: Code Mode, `tool_use_summary`, `tool_progress`, `permission_policy` je MCP-Werkzeug, `machinePolicy`, Gateway, Mods, Self-hosted Runner, OpenTelemetry, Sandbox, `mcpServersDelivery`.
- 2.1.333: SDK-Sessions beenden Hintergrund-Befehle, wenn der Host weg ist (`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0` schaltet es ab).

## MCP-Rückfragen (Elicitation)
Ohne `onElicitation` lehnt die CLI Rückfragen von MCP-Servern ab. FORGE führt sie als Freigabe mit `toolName = ELICITATION_TOOL` (`ApprovalGate.elicit`). Antworten absichtlich nicht im Verlauf. Browser-Anmeldung lässt sich am Telefon nur ablehnen.

## Stolperfalle: Git-Version auf dem Mac
Apple Git 2.39: `git merge-tree --merge-base` erst ab 2.40. Neue Git-Aufrufe dürfen nichts über 2.38 voraussetzen.

## Desktop-Komponenten ohne Tauri ansehen
Temporäre HTML-Datei in `apps/desktop` mit eigenem Einstieg in `src` (Komponente in `QueryClientProvider` und `TooltipProvider`, Daten per `queryClient.setQueryData`, `./styles.css`, `paintStoredDesign()`), `pnpm exec vite --port <frei> --strictPort`, dann `preview_interact`. Port 1466 ist oft belegt. Danach Dateien löschen, Vite beenden.
