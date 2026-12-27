---
title: "Agenten mit nicht committetem Stand starten (with_changes)"
summary: "Wie start_agent mit with_changes den nicht committeten Stand per Snapshot-Commit an einen Agenten gibt, ohne den Ordner der startenden Session anzufassen; wichtig bei Änderungen an WorktreeService.create oder GitEngine.exec."
tags: ["agenten","worktree","git","stolperfalle"]
updated: "2026-12-27T12:46:41.622Z"
---

## Entscheidung
`snapshot` in `packages/sidecar/src/automation/worktrees.ts` baut mit einem temporären Index (`GIT_INDEX_FILE`) einen losen Commit, bei dem der Branch des Agenten startet. Arbeitsbaum, echter Index und Branch der startenden Session bleiben unverändert. Neue Dateien mit Zugangsdaten oder Build-Ausgaben bleiben draußen. Ist nichts offen, startet der Branch bei HEAD, ohne leeren Commit.

`start_agent` ohne with_changes hängt bei offenen Dateien einen Hinweis an sein Ergebnis. Über `forge_control` geht dasselbe mit `start_session` (nur mit `agent: true`).

## Stolperfallen
- `GitEngine.env()` setzt `GIT_LITERAL_PATHSPECS=1`: magische Pfade wie `:/` funktionieren nicht. Deshalb laufen die Snapshot-Befehle im Toplevel mit Pfaden relativ dazu.
- Tests unter Windows: autocrlf wandelt beim Checkout im Worktree `\n` in `\r\n`, Dateiinhalte zeilenendenunabhängig vergleichen.
- Zurückführen: Hat die startende Session dieselben Änderungen inzwischen committet, lässt der Rebase den Snapshot-Commit als vorhanden fallen. Weiter geänderte Dateien können Konflikte geben, die wie üblich an den Agenten gehen.
