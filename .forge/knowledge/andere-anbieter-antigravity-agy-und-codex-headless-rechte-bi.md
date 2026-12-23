---
title: "Andere Anbieter: Codex und Antigravity führen Sessions oder helfen Claude (agents/, AgentSession, ProviderRuns, ACP)"
summary: "Wie FORGE Antigravity und Codex Sessions führen und für Claude arbeiten lässt, was mit echten CLIs gemessen wurde (Freigaben, Windows-Sandbox, Bildordner, Nutzung) und wo die Weichen sitzen. Vor Änderungen an sidecar/src/agents, providers oder ProviderCard lesen."
tags: ["agenten","sessions","forge-tools","sidecar","windows","stolperfalle","chat","ui"]
updated: "2026-12-23T16:33:15.098Z"
---

# Entscheidungen des Besitzers (2026-12-23)
- Beides gibt es: Claude gibt Arbeit weiter, wenn man einen Anbieter im Chat nennt („Mach das mit Codex Luna“), und Codex oder Antigravity können eine Session selbst führen. Alles nur über die Abos: kein API-Key, auch nicht der Gemini-Schlüssel aus den Telefoneinstellungen.
- Anbieter sind aus, bis der Nutzer sie einschaltet (nur lokal, nicht im Sync). Ihre Programme starten erst, wenn man sie nennt, wählt oder eine Seite mit ihrer Nutzung offen ist. Ausnahme: Beim Start von FORGE aktualisiert `providers.updateAll()` alle installierten Programme; dafür gibt es bewusst keine Einstellung.
- Ein Auftrag erscheint nur als Karte im Chat, keine zweite Zeile über dem Eingabefeld. In der Auswahl steht nur Name und Modell.

# Geführte Sessions (`packages/sidecar/src/agents`)
- `AgentSession` setzt `RuntimeSession` um und sendet Nachrichten in der Form des Claude-SDK (system/init, stream_event, assistant, user/tool_result, result). Verlauf, Karten, Sperrliste, Freigaben, Tests und Auto-Commit laufen dadurch unverändert. Werkzeuge heißen wie bei Claude Code (Edit, Write, MultiEdit, PowerShell oder Bash, Read).
- Treiber je Protokoll: `codex-driver.ts` (`codex app-server`), `acp-driver.ts` (`agy acp`, Agent Client Protocol). Neuer Anbieter mit ACP: Zeile in `agents/index.ts` und Adapter in `providers/`.
- Wer führt, steht in `sessions.agent` (fehlt im Protokoll bei Claude). `claudeSessionId` ist dann die Gesprächs-Id des anderen Programms.
- Nur Claude Code kann: verzweigen, zurücksetzen, Nachricht bearbeiten, Slash-Befehle, FORGE-Werkzeuge, weitergeben, Remote-Steuerung, Weitermachen nach Limit. Sidecar: `claudeOnly()` in `session-service.ts`, `live.agent` in `stream.ts`. Oberfläche: `agentOf()` in `lib/agents.tsx`. Neue Funktionen, die am Transkript oder Prozess von Claude hängen, brauchen dieselbe Weiche.
- `programOf()` in `lifecycle.ts` muss innerhalb von `exclusive()` stehen: davor entsteht ein Fenster, in dem zwei Nachrichten zwei Prozesse starten (`test/session-service.test.ts` „concurrency“).
- Tokens anderer Anbieter gehen nicht in `claude_usage` (Bedingung im INSERT in `db.ts`).

# Gemessen: Codex 0.180.0
- `approvalPolicy: "untrusted"` fragt vor jeder Änderung und jedem Befehl, der mehr als liest, auch mit `danger-full-access`. Nach einem Update von Codex neu prüfen, daran hängt die Sperrliste.
- Die Windows-Sandbox `unelevated` verbietet Unterprozesse: `node --test`, pnpm und Builds enden mit `spawn EPERM`. Geführte Sessions laufen unter Windows deshalb ohne sie (außer im Planmodus), weil FORGE jeden Schritt freigibt. Weitergegebene Aufträge (`codex exec`) behalten sie, dort prüft Claude die Tests selbst.
- `commandActions` kennt keine PowerShell-Befehle (immer `unknown`). Was sicher nur liest, entscheidet deshalb `agents/read-only.ts`, absichtlich streng.
- `codex exec`: ohne `-c approval_policy="never"` lehnt es jeden Befehl ab. Fortsetzen: Optionen vor `resume <id> -`.

# Gemessen: agy 1.6.3
- `agy acp` im Modus `default` fragt vor Änderungen und Befehlen. FORGE nutzt immer diesen Modus und antwortet selbst, nur Planen nutzt `plan`. `--mode plan` allein ist kein Leseschutz.
- `agy models` listet jede Stufe als eigenes Modell; `antigravityModels()` fasst sie zusammen, `--model gemini-helium --effort low` nimmt beides getrennt.
- Headless (`-p`): Verbotsregeln über `--settings`, `--no-server`, Auftrag als JSON-Zeile über stdin. In System-Temp darf agy immer schreiben: Tests in %TEMP% täuschen. Braucht ein Schritt eine Freigabe, endet der Lauf mit `SUCCESS` und leerer Antwort.
- Überlastung: `503 No capacity available` steht nur im Log (`--log-file`), agy versucht es minutenlang still weiter.
- Ohne Anmeldung öffnet jeder headless-Lauf den Browser: vorher `agy login --status`.

# Weitergegebene Aufträge (`providers/`, `sessions/provider-tools.ts`)
- Gleichzeitig: Claude Code startet zwei Aufrufe einer Antwort nur parallel, wenn das MCP-Werkzeug `readOnlyHint` trägt (`SessionTool.parallel`). Dann fragt es aber im **Planmodus nicht mehr**: Werkzeuge, die etwas ändern, müssen dort selbst ablehnen (`refuseWhilePlanning`). In default und acceptEdits fragt es weiter.
- Mehrere Schreiber im selben Ordner: `noteChanges` zeigt jedem nur seine Dateien, `run.shared` nennt die von beiden.
- Nutzung und Abo: `codex app-server` (`account/rateLimits/read`), `agy usage --json`. Google nennt das Abo nicht.
- Bilder: Codex `~/.codex/generated_images/<thread>/`, Antigravity `~/.gemini/antigravity-cli/brain/<conversation>/`. Bilder, die ein führender Codex macht, übernimmt `ProviderRuns.adoptImage`, damit die Karte sie zeigt.
- Die Karte liest `Gespeichert:`/`Saved:` aus dem Werkzeugergebnis: beide Sprachen mitziehen. Mit `CLAUDE_AUTO_BACKGROUND_TASKS` geht ein Aufruf nach 120 s in den Hintergrund, „is still running after“ ist kein Ende.

# Erlaubt?
Google erlaubt in Bedingungen und FAQ, das unveränderte `agy` aus einem anderen Harness zu starten, auch mit Konto. OpenAI schweigt zum Abo aus fremden Apps und empfiehlt für Automatisierung den API-Key. FORGE liest keine Anmeldedaten.

# Testen
`test/agents.test.ts` mit `fixtures/agents/fake-agent.mjs` (spielt beide Protokolle), `test/providers.test.ts` mit `fixtures/providers/fake-cli.mjs`. Beides ohne Konto.
