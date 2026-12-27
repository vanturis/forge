---
title: "Anonyme Nutzungsstatistik, Token-Erfassung (usageStats, modelUsage, claude_usage, services/stats)"
summary: "Wie FORGE Tokens aller Anbieter erfasst, was ab 17.10.2026 anonym an den Statistik-Dienst geht, wie die Seite live bleibt und was ein neuer Zähler braucht; nötig vor Änderungen an Zählung oder Dienst."
tags: ["sidecar","tokens","sdk","stolperfalle","telefon","stats"]
updated: "2026-12-27T12:49:48.360Z"
---

# Anonyme Nutzungsstatistik, Token-Erfassung (usageStats, modelUsage, claude_usage, services/stats)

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
- Codex und Antigravity zählen mit (2026-12-23). **Seit 2026-12-24 auch die Abos der anderen Anbieter** (`plans`, z. B. `{ codex: "plus" }`), vorher bewusst nicht. Das Programm von Antigravity nennt sein Abo nicht (`account()` liefert `plan: null`), die Seite zeigt dafür erst einen Reiter, wenn jemand eines meldet.
- Senden alle 5 Minuten, der Dienst nimmt höchstens eine Meldung je Installation alle 4 Minuten an. Beide Werte zusammen ändern.
- Die Seite heißt „Stats“, nicht „Live Stats“, und soll sich sichtbar von selbst bewegen.

## Seite bleibt live (seit 2026-12-24)
- `/api/v1/live` alle 10 Sekunden: online, Summen aller Zähler, Tokens pro Minute (`getLive`, 8 Sekunden im Prozess, eine Abfrage für alle Besucher). `/api/v1/totals` jede Minute für die Diagramme.
- Hauptzahlen gleiten in 9,5 Sekunden zum neuen Stand (`glide` in `AnimatedNumber`), Tokens mit drei Nachkommastellen (`f.running`), sonst sieht man bei „86,9 Mrd.“ keine Bewegung. Nichts wird hochgerechnet.

## Client (`packages/sidecar/src/stats/usage-stats.ts`)
- Nur in der installierten App (`FORGE_RUNTIME_DIR`). `POST /api/v1/report` mit kumulativen `counters` (alles aus `UsageTotals` außer `models`, neue Felder gehen automatisch mit), `models`, `plan`, `plans`, `language`. Aus und schon gesendet: einmal `DELETE`. 429 gilt als gesendet.
- `models`: nur IDs, die `MODEL_ID` erfüllen, die 20 mit den meisten Tokens. Eine ungültige ID ließe den Dienst die ganze Meldung mit 400 ablehnen. Dasselbe gilt für Abos, deshalb `planKey`.
- `plan` kommt aus `readPlan()` in `claude/diagnostics.ts` (aus `.claude.json`, kein Prozess, keine E-Mail), `plans` aus `providers.knownUsage()` (letzte Messung, startet kein Programm).
- Installations-ID in `<dataDir>/usage-stats.json`, bewusst nicht in den Einstellungen (Backup und Sync würden sie kopieren).
- Prüfen mit echten Daten: Kopie von `%APPDATA%\forge\forge.db` plus `-wal` in einen Temp-Ordner, `new Db(kopie).usageTotals()` in einer temporären Vitest-Datei.

## Zähler ohne eigene Tabelle (`stats_counters`, seit 2026-11-15)
- `Db.countStat("toolCalls" | "commits")`, ohne Stichtag und Nachtragen.
- `toolCalls` zählt `SessionStream.handle` bei jedem `tool.use` des Live-Streams, für jeden Anbieter. Bewusst nicht in `appendEvent`: `importHistory` schreibt auch Ereignisse, die nicht FORGEs Arbeit sind.
- `commits`: Hook `GitEngine.onCommit`, nach jedem gelungenen `GitEngine.commit()`. Nicht gezählt: Merge-Commits, `initialCommit` und was die KI selbst committet.
- Telefonzeit: Summe angenommener Anrufe aus `phone_calls` (Angabe möglicherweise veraltet: den früheren Bezeichner des Zählers gibt es im Projekt nicht mehr).

## Neuer Zähler oder neues Feld (Checkliste)
`UsageTotals` und `usageTotals()`; im Dienst `COUNTER_KEYS` und `COUNTER_LIMITS` in `report.ts`, Seite `charts.tsx`, Texte in `messages.ts`; Datenschutztexte: `setup.usageStats.sent` und `views…usageStatsText` unter `apps/desktop/src/i18n/{de,en}/`, `README.md`, `README.de.md`, `docs/SECURITY.md`, `docs/SECURITY.de.md`, `services/stats/README*.md`, Docs-Seite `content/docs/pages/privacy.ts` und „Was erfasst wird“ auf der Seite. Ein alter Dienst ignoriert unbekannte Schlüssel. Der Dienst muss vor der App online sein.

## Tests
`packages/sidecar/test/usage-stats.test.ts` (auch Migration und andere Anbieter), `services/stats/src/lib/*.test.ts`. Mit `STATS_TEST_DATABASE_URL` teilen sich `history` und `downloads` eine Datenbank: einzeln starten, sonst stören sie sich.
