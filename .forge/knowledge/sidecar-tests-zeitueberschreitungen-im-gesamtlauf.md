---
title: "Sidecar-Tests: richtig starten, Zeitüberschreitungen, neue Spalten in Migrations-Tests, Bash-Heredocs unter Windows"
summary: "Sidecar-Tests nie mit nacktem vitest run starten (nimmt die E2E-Tests mit echtem Claude mit), Fehlschläge einzeln wiederholen, bei einer neuen Datenbankspalte zwei Tests anpassen; Backslashes in Bash-Heredocs."
tags: ["windows","tests","sidecar","stolperfalle"]
updated: "2026-12-27T12:45:54.621Z"
---

## Starten
`pnpm test` in `packages/sidecar` schließt `test/e2e/**` aus. **`pnpm exec vitest run` ohne Dateien nicht verwenden**: Es nimmt die E2E-Tests mit der echten CLI mit. Ergebnis am 2026-12-22: über 6 Minuten, viele rote Tests, Verbrauch im Abo. Mit Dateinamen ist der Aufruf in Ordnung.

## Neue Spalte in `projects` oder `sessions`
`search-index.test.ts` und `usage-stats.test.ts` drehen eine Datenbank auf einen alten Stand zurück und schreiben dann mit dem heutigen Code. Jede neue Spalte muss dort beim Aufbau ergänzt und danach wieder entfernt werden, sonst „table projects has no column named …“ oder, irreführend, nur `EPERM` beim Aufräumen: Die Datenbank blieb nach dem eigentlichen Fehler offen, und `finally` verdeckt ihn.

## Zeitüberschreitungen im Gesamtlauf
Git-lastige Tests (removal, worktrees, full-install, preview, providers) brauchen unter Last über 5 s. Ursache sind viele echte Git-Prozesse unter Windows, nicht die Änderung. Erst einzeln wiederholen. Tritt es öfter auf: dem `describe` ein `{ timeout: 30_000 }` geben.

## Bash-Heredocs verlieren Backslashes
In Bash-Heredocs gehen hier Backslashes verloren (`\n`, `\``), ohne Fehlermeldung. Code mit Escapes oder mehrzeiligen Strings mit Edit oder Write ändern.
