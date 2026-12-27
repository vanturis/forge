---
title: "KI bedient FORGE: forge_info, forge_control (ControlService, coverage.ts), dev_settings, own-server, commandsIn"
summary: "Wie Sessions jedes Anbieters fast alles in FORGE steuern, wo eine neue RPC-Methode eingetragen wird, was immer der Nutzer bestätigt und warum die KI früher eigene Dev-Server startete."
tags: ["forge-tools","sidecar","agenten","konvention","stolperfalle"]
updated: "2026-12-27T12:46:19.994Z"
---

Wunsch des Besitzers (2026-12-26): Die KI soll so gut wie alles in FORGE steuern können, bei allen Anbietern gleich, die Dev-Tools uneingeschränkt und nicht nur für pnpm.

## forge_info und forge_control (`packages/sidecar/src/control/`)
- **Jede neue RPC-Methode** gehört in `coverage.ts`: entweder einem Bereich zugeordnet (`CONTROL_TOOL_FOR`) oder mit Grund ausgenommen (`NOT_IN_CONTROL`). `test/control-coverage.test.ts` schlägt sonst fehl. Danach Bereich in `tools.ts`, Ausführung in `control-service.ts`, Texte in `i18n/*/control.ts` und `control-tools.ts`. Bis 2026-12-27 hing das an den Telefon-Werkzeugen.
- `forge_info` liest nur, `forge_control` ändert. Argumente sind **JSON als Text**, kein offenes Objekt: solche Schemata reichen nicht alle Programme an ihr Modell weiter.
- **Sicherheit:** Was Regeln lockert, FORGE beendet oder endgültig löscht, bestätigt der Nutzer auf einer Karte, auch in Autonomous: Ein gelesener Text darf das nicht auslösen können. Freigaben beantworten fehlt absichtlich, sonst gäbe sich eine Session selbst frei. Neue Bereiche daraufhin prüfen.
- Fremde Texte (Titel, Namen) gehen durch `asData`, damit sie nicht als Anweisung gelesen werden.
- Eine Session kann sich nicht selbst stoppen, schließen, löschen oder beschreiben (`another`).
- Nicht für Agenten in Worktrees und nicht in Projekten mit `no-network` oder `project-files-only`.

## Dev-Tools
- Neues Werkzeug erkennen: Eintrag in `FINDERS` (`projects/dev-command.ts`) und Muster in `own-server.ts`. Docker Compose steht bewusst zuletzt, Compose-Dateien enthalten oft nur die Datenbank.
- **Sperrliste:** Befehle, die FORGE erst später ausführt, liefen am Shell-Schutz vorbei. `commandsIn` (`sessions/approvals.ts`) prüft deshalb jedes Feld, das auf `command` endet, in allen `mcp__forge__`-Aufrufen. Neue Felder mit Shell-Befehlen so benennen.
- Antworten und Karten nennen von Variablen nur die Namen.

## Eigene Dev-Server der KI
- **Ursache:** `dev_control` gab keine Adresse zurück, und nirgends stand, dass FORGE den Server führt. Jetzt wartet `DevEnvironment.control` bis zu 45 s auf die Adresse oder nennt den Fehler mit Ausgabe.
- `ApprovalGate.guard` hält den Startbefehl in der Shell **einmal** an und verweist auf `dev_control`; derselbe Befehl ein zweites Mal geht durch.
