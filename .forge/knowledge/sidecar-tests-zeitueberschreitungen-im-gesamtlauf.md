---
title: "Sidecar-Tests: richtig und schnell starten, Zeitüberschreitungen, Bash-Heredocs unter Windows"
summary: "Sidecar-Tests nie mit nacktem vitest run starten (nimmt die E2E-Tests mit echtem Claude mit), lange Testdateien über Zeilenfilter aufteilen, Fehlschläge mit 5 s einzeln wiederholen; Backslashes in Bash-Heredocs."
tags: ["windows","tests","sidecar","stolperfalle"]
updated: "2026-12-22T07:43:26.999Z"
---

## Sidecar-Tests starten
- `pnpm test` in `packages/sidecar` schließt `test/e2e/**` aus. **`pnpm exec vitest run` ohne Dateien nicht verwenden**: Es nimmt die E2E-Tests mit der echten CLI mit, ohne deren Build-Schritt. Ergebnis am 2026-12-22: über 6 Minuten, viele rote Tests, Verbrauch im Abo. Mit Dateinamen ist der Aufruf in Ordnung.
- Den Gesamtlauf bremsen zwei Dateien, weil ihre Tests nacheinander laufen: `phone-call.test.ts` (knapp 2 min) und `session-service.test.ts`. Aufteilen geht über Zeilenfilter: `pnpm exec vitest run --maxWorkers=1 test/phone-call.test.ts:612 test/phone-call.test.ts:640 …` (Zeilen der `it(`), je vier Teile gleichzeitig, der Rest der Dateien daneben. So dauert alles ca. 80 s statt mehrerer Minuten.

## Zeitüberschreitungen im Gesamtlauf
Git-lastige Tests (removal, worktrees, full-install, preview) brauchen unter Last über 5 s (Vitest-Standard). Ursache sind viele echte Git-Prozesse unter Windows, nicht die Änderung. Erst einzeln wiederholen. Tritt es öfter auf: dem `describe` ein `{ timeout: 30_000 }` geben (so bei restoreTo, FullInstallService, removeProject).
EPERM beim Aufräumen eines Temp-Ordners: Ein gerade beendeter Prozess hält ihn noch. `tempDir().cleanup` in `test/helpers.ts` wiederholt das Löschen deshalb.

## Bash-Heredocs verlieren Backslashes
In Bash-Heredocs gehen hier Backslashes verloren (`\n`, `\``), ohne Fehlermeldung. Code mit Escapes oder mehrzeiligen Strings mit Edit oder Write ändern.
