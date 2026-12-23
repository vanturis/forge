---
title: "Autonom ohne Rückfragen: Claude Code fragt bei rm und im Planmodus trotzdem (fromCli, withoutUser, approvals)"
summary: "Warum autonome Sessions trotzdem Freigabekarten zeigten (rm-Schutzprüfung der CLI, Planmodus ignoriert allowedTools), wie FORGE sie selbst beantwortet und welche Rückfragen bewusst bleiben. Vor Änderungen an Freigaben lesen."
tags: ["sessions","sidecar","sdk","stolperfalle"]
updated: "2026-12-23T14:27:08.890Z"
---

Stand 2026-12-23. Wunsch des Besitzers: Autonome Sessions zeigen keine Freigabekarten.

## Ursachen
1. **rm-Schutzprüfung:** Claude Code ruft `canUseTool` auch in `bypassPermissions` auf, wenn das Ziel eines `rm`/`rmdir` nicht sicher ist: Variablen (`rm "$W/$f"`), Globs nach einem `cd` (`cd x && rm -rf out/*`), `bash -c "... rm ..."`, Heredocs. Der Grund steht in `approval.request.reason`.
2. **Planmodus** (mit CLI 2.1.357 gemessen): `allowedTools` gilt dort nicht für MCP-Werkzeuge, die CLI fragt trotzdem, auch bei `mcp__forge__knowledge_read`. Ausnahme: Werkzeuge mit `annotations.readOnlyHint: true`. Gefragt wird auch bei ändernden Befehlen (`mkdir`), `reason` ist dann null. Ohne Frage laufen `ls`, `node -e`, WebFetch, WebSearch.

## Lösung
- `claude/runtime.ts`, `canUseTool`: FORGE-Werkzeuge mit `autoAllow: true` werden in jedem Profil und Modus direkt erlaubt.
- `sessions/approvals.ts`, `fromCli()` ist der Weg für Anfragen der CLI (`onApproval`), `withoutUser()` entscheidet:
  - Session auf `bypassPermissions`: erlaubt.
  - Planmodus in einem autonomen Projekt: abgelehnt mit `planModeBlocked` (Claude plant weiter). Nicht erlauben: Die Oberfläche verspricht „ändert nichts“.
  - Andere Profile: Karte wie bisher.
- `request()` fragt immer den Nutzer. `confirmInChat` (`remove_project`) und `elicit` (MCP-Rückfragen) nutzen es direkt. Nicht auf `fromCli` umstellen.
- AskUserQuestion und ExitPlanMode kommen immer als Karte.
- Protokoll: Tabelle `approvals`, `source = "profile"`.

Die Sperrliste (`policy/guard.ts`, PreToolUse) läuft vorher und gilt weiter. Grenze: `rm-root` erkennt nur ausgeschriebene Ziele, nicht `rm -rf "$X"/*` mit leerem `$X`. Das fing bisher nur die Rückfrage der CLI ab.

## Nachsehen, was gefragt wurde
`%APPDATA%\forge\forge.db*` (samt -wal) in einen Temp-Ordner kopieren, mit `node:sqlite` lesen: `events` mit `type = 'approval.request'`, Feld `reason` im `body`. Den Modus zu dem Zeitpunkt zeigt das letzte `session.init` davor, nicht `sessions.permission_mode`.
