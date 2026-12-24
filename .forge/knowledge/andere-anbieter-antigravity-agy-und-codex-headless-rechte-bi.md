---
title: "Andere Anbieter: Codex und Antigravity führen Sessions oder helfen (AgentSession, program-hooks, SmallTasks, ACP)"
summary: "Wie FORGE Codex und Antigravity Sessions führen und Arbeit übernehmen lässt, mit denselben Funktionen wie Claude Code; was mit den echten CLIs gemessen wurde und wo die Weichen sitzen. Vor Änderungen an sidecar/src/agents, providers oder config/providers lesen."
tags: ["agenten","sessions","forge-tools","sidecar","windows","stolperfalle","chat","ui"]
updated: "2026-12-24T14:51:50.831Z"
---

# Entscheidungen des Besitzers
- Codex und Antigravity sollen in FORGE **dieselben Funktionen haben wie Claude Code**. Jede neue Funktion für alle Anbieter bauen, Texte neutral („die KI“, „der Anbieter“), Slash-Befehle, Erweiterungen, Diagnose und Regeln je Anbieter.
- Was ein Programm nicht kann, wird gar nicht erst angeboten oder mit klarer Meldung abgelehnt. Einzige Weiche: `AGENT_FEATURES` in `packages/protocol/src/providers.ts`, geprüft von `test/agent-features.test.ts`. Nie nach dem Namen verzweigen.
- Alles nur über die Abos: kein API-Key, auch nicht der Gemini-Schlüssel aus den Telefoneinstellungen.
- Anbieter sind aus, bis der Nutzer sie einschaltet (nur lokal, nicht im Sync).
- Ein Auftrag erscheint nur als Karte im Chat, keine zweite Zeile über dem Eingabefeld.
- Neue Versionen durchsehen: `anbieter-auf-den-neuesten-stand-bringen-providers-check-prov`.

# Geführte Sessions (`packages/sidecar/src/agents`)
- `AgentSession` setzt `RuntimeSession` um und sendet Nachrichten in der Form des Claude-SDK. Verlauf, Karten, Sperrliste, Freigaben, Tests und Auto-Commit laufen dadurch unverändert.
- Treiber je Protokoll: `codex-driver.ts` (`codex app-server`), `acp-driver.ts` (`agy acp`). Wer führt, steht in `sessions.agent`; `claudeSessionId` ist dann die Gesprächs-Id des anderen Programms.
- Wechsel des Programms hinter einer Session (Neustart, Handy) laufen nacheinander über `exclusive()`, sonst trifft eine Nachricht auf einen halben Wechsel.
- FORGE-Werkzeuge: `forge-mcp-server.ts` (HTTP auf 127.0.0.1, Token je Session). `lead-tools.ts` ersetzt AskUserQuestion und ExitPlanMode.
- `conversations.ts`: verzweigen, löschen, Slash-Befehle, Gespräche aus dem Terminal. Zurückspulen über `snapshots.ts` (braucht Git).
- Oberfläche: `AgentContext` und `agentText()` in `lib/agents.tsx` ersetzen „Claude“ in Texten. Texte im Chat müssen durch `say(...)` laufen; Karten außerhalb des Chats brauchen den Provider selbst.
- `programOf()` in `lifecycle.ts` muss innerhalb von `exclusive()` stehen, sonst starten zwei Nachrichten zwei Prozesse.
- Kurze Texte laufen über `sessions/small-tasks.ts`, nicht direkt `runtime.complete` rufen.
- Regeln: Codex liest `CLAUDE.md` über `project_doc_fallback_filenames`, Antigravity bekommt den Inhalt in die Systemanweisung.
- Die Liste der Terminal-Gespräche lässt eigene Aufträge weg (`ProviderRuns.ownThreads`).

# Sicherheit: Hook immer, dazu ein Wächter (seit 2026-12-24)
- `program-hooks.ts` hängt FORGEs Prüfung vor **jeden** Aufruf, auch Lesen, ohne Nutzer-Konfiguration zu ändern: Codex per `-c hooks.PreToolUse` und Vertrauens-Hash (je Programmdatei gemerkt), agy per `--add-dir` auf einen Ordner mit `.agents/hooks.json`. Kosten je Aufruf: Codex 250 ms (PowerShell), agy 60 ms.
- Alle Codex-Prozesse teilen einen Hook, sonst bräuchte jede Session einen neuen Hash. Wem ein Aufruf gehört, sagt die Umgebungsvariable `FORGE_GUARD_KEY`; `-` steht für den gemeinsamen Remote-Prozess.
- `verify()` in `agent-session.ts`: Lief etwas Änderndes, ohne dass Hook oder Rückfrage es zeigte, endet der Durchlauf. Zeigte es nur der Hook, kommt einmal ein Hinweis. Nimmt ein Programm den Hook nicht an, läuft die Session weiter und sagt es.
- Codex bekommt immer `approvalsReviewer: "user"`: Für manche Konten ist sonst ein Modell der Prüfer.

# Stoppen und Nachrichten während der Arbeit
- Stoppen vor dem ersten Durchlauf meldet sofort ein Ende, sonst blieb die Session auf „stopping“ hängen.
- Codex nennt den Durchlauf etwa 45 ms, bevor er beginnt, und lehnt `turn/interrupt` bis dahin ab („no active turn“). Der Treiber wiederholt.
- agy ab 1.6.4: Ein zweites `session/prompt` geht in den laufenden Durchlauf. Das erste endet dabei sofort mit `end_turn`, das zweite übernimmt; der Treiber macht daraus einen Durchlauf und zählt die Tokens zusammen. Solange eine Freigabe offen ist, lehnt agy ab (-32603), FORGE hält die Nachricht zurück.

# Was die Programme nicht können
Antigravity: kein Fast Mode, keine Hintergrundbefehle, kein Verzweigen bei einer Nachricht (dann neues Gespräch mit Verlauf als Text), kein Umbenennen. Nur Claude Code: Subagenten-Dateien.

# Gemessen: Codex 0.180.0
- `approvalPolicy: "untrusted"` fragt vor jeder Änderung und jedem Befehl, der mehr als liest.
- Windows: Die Sandbox `unelevated` verbietet Unterprozesse (`spawn EPERM`), `read-only` mit `never` verweigert sogar `git status`. Deshalb ohne Sandbox, auch beim Planen; FORGE lehnt Änderungen dort selbst ab.
- `commandActions` kennt keine PowerShell-Befehle; was sicher nur liest, entscheidet `agents/read-only.ts`.
- Nach Prozessende hat ein Gespräch kurz noch einen „active writer“: `whenFree()`. Ein Gespräch, auf dem Abzweigungen bauen, lässt sich nur archivieren.
- `plugin/list` ohne `marketplaceKinds:["local"]` hängt über 40 s; `plugin/search` braucht 0,75 s je Treffer, daher `SEARCH_LIMIT = 10`.
- `codex exec`: ohne `-c approval_policy="never"` lehnt es jeden Befehl ab. Fortsetzen: Optionen vor `resume <id> -`.

# Gemessen: agy 1.6.3 und 1.6.4
- `agy acp` im Modus `default` fragt vor Änderungen und Befehlen. Ausnahmen: im **System-Temp schreibt agy immer ohne Frage**, und gespeicherte `allow`-Regeln des Nutzers gelten auch in ACP. `--mode plan` allein ist kein Leseschutz.
- Löschen nur über `agy conversations clean --yes <id>`. MCP in `~/.gemini/config/mcp_config.json`. Plugins ohne Marketplace, aber `import claude`.
- Headless (`-p`): Verbotsregeln über `--settings`, Auftrag als JSON-Zeile über stdin. Braucht ein Schritt eine Freigabe, endet der Lauf mit `SUCCESS` und leerer Antwort.
- Überlastung (`503 No capacity available`) steht nur im Log (`--log-file`). Ohne Anmeldung öffnet jeder headless-Lauf den Browser: vorher `agy login --status`.

# Weitergegebene Aufträge (`providers/`, `sessions/provider-tools.ts`)
- In jede Richtung, auch Claude Code ist Helfer (`providers/claude.ts`).
- Claude Code startet zwei Aufrufe nur parallel, wenn das MCP-Werkzeug `readOnlyHint` trägt (`SessionTool.parallel`), fragt dann aber im **Planmodus nicht mehr**: ändernde Werkzeuge lehnen dort selbst ab (`refuseWhilePlanning`).
- Bilder: Codex `~/.codex/generated_images/<thread>/`, Antigravity `~/.gemini/antigravity-cli/brain/<conversation>/`.
- Die Karte liest `Gespeichert:`/`Saved:` aus dem Werkzeugergebnis: beide Sprachen mitziehen. Nach 120 s geht ein Aufruf in den Hintergrund, „is still running after“ ist kein Ende.

# Erlaubt?
Google erlaubt das unveränderte `agy` aus einem anderen Harness, auch mit Konto. OpenAI schweigt zum Abo aus fremden Apps und empfiehlt den API-Key. FORGE liest keine Anmeldedaten.

# Testen
Ohne Konto: `agents`, `agent-features`, `providers`, `provider-config`, `small-tasks`, `session-modules`, `remote-agents` (Fake: `fixtures/agents/fake-agent.mjs`). Mit den echten Programmen: `pnpm providers:contract`. `/review` von Codex nicht im FORGE-Repo starten: Es fährt die ganze Testsuite.
