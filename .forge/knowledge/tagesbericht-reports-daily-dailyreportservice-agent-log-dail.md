---
title: "Tagesbericht unter Einstellungen, Nutzung (DailyReport, openReport, agent_log, claude_usage, Cache-Lesen)"
summary: "Wo der Tagesbericht steht, warum es agent_log, claude_usage und den Reflog-Rückgriff gibt, warum Cache-Lesen getrennt steht und was neue KI-Aufrufe brauchen, um mitzuzählen."
tags: ["sidecar","agenten","git","ui","tokens","usage","stolperfalle"]
updated: "2026-12-27T12:45:09.751Z"
---

## Ort
Seit 2026-12-27 ein Reiter unter Einstellungen, Nutzung (Wunsch des Besitzers: für eine eigene Seite zu wenig). Alle Wege (Palette, Rechtsklick auf ein Projekt) gehen über `openReport(projectId)`. `openSettings("usage")` öffnet dagegen immer „Abos und Limits“.

## Tokens und Arbeitszeit
- **Eigene Tabelle `claude_usage` ohne Fremdschlüssel:** Events einer Session gehen mit ihr, die eines Agenten also beim Merge.
- **Neue KI-Aufrufe** müssen über `meterKey(...)` in den TokenMeter und einen `purpose` mitgeben (`ForgeUsagePurpose`), sonst fehlen sie oder landen unter „Sonstiges“.
- **Cache-Lesen steht getrennt.** `cache_read_input_tokens` ist bei jeder Anfrage der ganze bisherige Kontext: Ein Durchlauf mit 87 Anfragen hat 16 Mio., ein Tag 72 Mio., 99 % der Summe. Der Besitzer hielt das für einen Fehler. „Tokens“ meint deshalb Eingabe, Ausgabe und Cache schreiben.
- `workMs` zählt parallele Arbeit doppelt, `activeMs` nur Uhrzeit mit mindestens einem Durchlauf.
- `formatTokens` endet auf Deutsch auf „Tsd.“ oder „Mio.“: im Satz danach ein Wort, kein zweiter Punkt.
- Für ein einzelnes Projekt zählt vom Eigenverbrauch nur `auto`, Hilfsaufrufe tragen kein Projekt.

## Agenten und Commits
- **`agent_log`:** Nach Zusammenführen oder Verwerfen sind Worktree-Projekt und Sessions gelöscht, deshalb schreibt `AgentFinisher.finish` vorher einen Schnappschuss.
- **„0 zusammengeführt“, obwohl gemergt wurde:** Merges von Hand stehen nicht in `agent_log`. Rückgriff ist der Reflog (`GitEngine.mergesBetween`), der nach 90 Tagen verfällt und nur für den Ordner gilt, in dem gemergt wurde.
- `git log --since/--until` nur im Format `YYYY-MM-DD HH:MM:SS +0000`: ISO mit Millisekunden liest git unzuverlässig.
- Projekte ohne Session am Tag nur fragen, wenn `headMovedSince` es nahelegt, sonst startet je untätigem Projekt ein git-Prozess.

## Farben
`--color-accent` liegt für dunkle Flächen über dem Helligkeitsband, deshalb `accent-strong` für Werte und `tile-blue` für „neu gelesen“.
