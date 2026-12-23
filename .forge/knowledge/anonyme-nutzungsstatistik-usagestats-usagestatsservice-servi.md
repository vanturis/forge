---
title: "Anonyme Nutzungsstatistik und Token-Erfassung (usageStats, modelUsage, claude_usage.agent, services/stats)"
summary: "Wie FORGE Tokens aller Anbieter erfasst (claude_usage mit Spalte agent), welche Summen ab Stichtag 17.10.2026 anonym an den Statistik-Dienst gehen und welche Stellen ein neuer Zähler braucht; nötig vor Änderungen an Token-Zählung, Zählern oder dem Dienst."
tags: ["sidecar","tokens","sdk","stolperfalle","einstellungen","telefon","stats"]
updated: "2026-12-23T19:42:55.874Z"
---

## Tabelle claude_usage zählt alle Anbieter (seit 2026-12-23)
- Der Name stammt aus der Zeit, als nur Claude Sessions führte. Spalte `agent` (`claude`, `codex`, `antigravity`). Eine Migration hat die alten Durchläufe von Codex und Antigravity aus den Ereignissen nachgetragen.
- Alles, was mit dem **Claude-Abo** rechnet (`claudeCallsSince`, Anteil am Limit, Prognose), muss auf `agent = 'claude'` filtern.
- Andere Programme melden den Durchlauf, nicht das Modell: Gezählt wird das Modell der Session, sonst der Name des Anbieters.
- Weitergegebene Aufträge (`ProviderRuns.record`, Zweck `job`) und kurze Texte anderer Anbieter (`SmallTasks`) landen über `agentTokens()` in derselben Tabelle. Codex zählt Cache-Tokens in `input_tokens` mit, `runUsage(…, cachedInside)` zieht sie ab.
- Kosten gibt es nur für Claude. Mittelwerte je Durchlauf deshalb durch die Durchläufe von Claude teilen (`claudeTurns - codexTurns - antigravityTurns`).

## Claude: modelUsage, nicht usage (Stolperfalle, behoben 2026-10-18)
- Im Ergebnis der Agent SDK ist `usage` nur die Hauptschleife. Vollständig ist `modelUsage` (pro Modell, inkl. `costUSD`, auch Subagenten).
- `modelUsage` ist kumulativ über die Durchläufe eines Claude-Prozesses. `Db.appendEvent` bildet die Differenz zum letzten `turn.result` derselben Session (`lastModelTotals`, überspringt abgestürzte Läufe mit Nullen) über `modelDelta`; sinkt ein Stand, gelten die eigenen Felder des Durchlaufs.
- Einmal-Aufrufe (`recordClaudeUsage`: Titel, Commit-Nachrichten, Telefon) nehmen `modelUsage` direkt.
- Modell-IDs mit `[1m]` schickt die App roh, die Statistikseite fasst sie zusammen (`modelLabel` in `services/stats/src/lib/models.ts`, dort auch die Namen von GPT und Gemini).

## Entscheidungen des Besitzers
- Eigener Dienst in `services/stats` (`USAGE_STATS_URL` in `packages/protocol/src/support.ts`). Nicht automatisch deployt.
- **Stichtag** `USAGE_STATS_SINCE` = 2026-10-17T00:00Z in `persistence/db.ts`; `usageTotals(since)` filtert alles danach.
- Zustimmung: einmal fragen (`UsageStatsPrompt`), ohne Antwort an. Er will alles Sinnvolle sehen, aber nichts, was Nutzer ausspäht.
- Codex und Antigravity zählen mit (2026-12-23). Abos anderer Anbieter werden nicht gesendet, `plan` ist nur das Claude-Abo.
- Senden alle 5 Minuten, der Dienst nimmt höchstens eine Meldung je Installation alle 4 Minuten an. Beide Werte zusammen ändern.

## Client (`packages/sidecar/src/stats/usage-stats.ts`)
- Nur in der installierten App (`FORGE_RUNTIME_DIR`). `POST /api/v1/report` mit kumulativen `counters` (alles aus `UsageTotals` außer `models`, neue Felder gehen automatisch mit), `models`, `plan`, `language`. Aus und schon gesendet: einmal `DELETE`. 429 gilt als gesendet.
- `models`: nur IDs, die `MODEL_ID` erfüllen, die 20 mit den meisten Tokens. Eine ungültige ID ließe den Dienst die ganze Meldung mit 400 ablehnen.
- `plan` kommt aus `readPlan()` in `claude/diagnostics.ts` (aus `.claude.json`, kein Prozess, keine E-Mail).
- Installations-ID in `<dataDir>/usage-stats.json`, bewusst nicht in den Einstellungen (Backup und Sync würden sie kopieren).
- Prüfen mit echten Daten: Kopie von `%APPDATA%\forge\forge.db` plus `-wal` in einen Temp-Ordner, `new Db(kopie).usageTotals()` in einer temporären Vitest-Datei.

## Zähler ohne eigene Tabelle (`stats_counters`, seit 2026-11-15)
- `Db.countStat("toolCalls" | "commits")`, ohne Stichtag und Nachtragen.
- `toolCalls` zählt `SessionStream.handle` bei jedem `tool.use` des Live-Streams, für jeden Anbieter. Bewusst nicht in `appendEvent`: `importHistory` schreibt auch Ereignisse, die nicht FORGEs Arbeit sind.
- `commits`: Hook `GitEngine.onCommit`, nach jedem gelungenen `GitEngine.commit()`. Nicht gezählt: Merge-Commits, `initialCommit` und was die KI selbst committet.
- `phoneMs`: Summe angenommener Anrufe aus `phone_calls`.

## Neuer Zähler oder neues Feld (Checkliste)
`UsageTotals` und `usageTotals()`; im Dienst `COUNTER_KEYS` und `COUNTER_LIMITS` in `report.ts`, Seite `charts.tsx`, Texte in `messages.ts`; Datenschutztexte: `setup.usageStats.sent` und `views…usageStatsText` unter `apps/desktop/src/i18n/{de,en}/`, `README.md`, `README.de.md`, `docs/SECURITY.md`, `docs/SECURITY.de.md`, `services/stats/README*.md` und „Was erfasst wird“ auf der Seite. Ein alter Dienst ignoriert unbekannte Schlüssel.

## Tests
`packages/sidecar/test/usage-stats.test.ts` (auch Migration und andere Anbieter), `services/stats/src/lib/*.test.ts`.
