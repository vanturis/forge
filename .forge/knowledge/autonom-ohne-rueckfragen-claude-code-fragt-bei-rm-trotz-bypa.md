---
title: "Autonom ohne Rückfragen: Claude Code fragt bei rm trotz bypassPermissions (fromCli, runsUnasked, approvals)"
summary: "Warum autonome Sessions trotzdem Freigabekarten zeigten (rm-Schutzprüfung der CLI), wie FORGE sie selbst beantwortet und welche Rückfragen bewusst bleiben. Vor Änderungen an Freigaben lesen."
tags: ["sessions","sidecar","sdk","stolperfalle"]
updated: "2026-12-23T12:33:37.543Z"
---

Stand 2026-12-23.

## Ursache
Claude Code ruft `canUseTool` auch in `bypassPermissions` auf, wenn seine Schutzprüfung für `rm`/`rmdir` das Ziel nicht sicher bestimmen kann: Variablen (`rm "$W/$f"`), Globs nach einem `cd` (`cd x && rm -rf out/*`), `bash -c "... rm ..."`, schwer lesbare Befehle mit Heredocs. Der Grund steht in `approval.request.reason` („Dangerous rm operation on …“, „This shell -c script runs rm and could not be checked“).

## Lösung
`packages/sidecar/src/sessions/approvals.ts`:
- `fromCli()` ist der Weg für Anfragen der CLI (`onApproval`). Steht die Session auf `bypassPermissions`, gibt `runsUnasked()` sie frei. Protokoll: Tabelle `approvals`, `source = "profile"`, `reason` = Grund der CLI.
- `request()` fragt immer den Nutzer. `confirmInChat` (`remove_project`) und `elicit` (MCP-Rückfragen) nutzen es direkt. Nicht auf `fromCli` umstellen.
- Weiter gefragt wird bei AskUserQuestion, ExitPlanMode und im Planmodus eines autonomen Projekts (dort fragt die CLI auch bei FORGE-Werkzeugen wie `knowledge_read`).
- Entscheidend ist `permissionMode` der Session, nicht das Profil.

Die Sperrliste (`policy/guard.ts`, PreToolUse) läuft vorher und gilt weiter. Grenze: `rm-root` erkennt nur ausgeschriebene Ziele, nicht `rm -rf "$X"/*` mit leerem `$X`. Das fing bisher nur die Rückfrage der CLI ab.

## Nachsehen, was gefragt wurde
`%APPDATA%\forge\forge.db*` (samt -wal) in einen Temp-Ordner kopieren, mit `node:sqlite` lesen: `events` mit `type = 'approval.request'`, Feld `reason` im `body`.
