---
title: "KI bedient FORGE: forge_info, forge_control, dev_settings, weitere Prozesse, Dev-Server (own-server, commandsIn)"
summary: "Wie Sessions jedes Anbieters fast alles in FORGE steuern (über die Telefon-Schicht), wie die Dev-Tools beliebige Werkzeuge und mehrere Prozesse führen und warum Claude früher eigene Dev-Server startete."
tags: ["forge-tools","sidecar","agenten","telefon","stolperfalle"]
updated: "2026-12-26T13:36:40.981Z"
---

Gebaut 2026-12-26 auf Wunsch des Besitzers: Die KI soll die nativen FORGE-Funktionen nutzen und so gut wie alles in FORGE steuern können, bei allen Anbietern gleich, die Dev-Tools uneingeschränkt und nicht nur für pnpm.

## forge_info und forge_control (`sessions/forge-control.ts`)
- Beide sitzen auf den Werkzeugen des Telefons (`PHONE_TOOLS`, `PhoneService.chatToolset`). Eine neue Funktion, die nach der Projektregel ein Telefon-Werkzeug bekommt, ist damit von selbst auch im Chat steuerbar. Nichts doppelt bauen.
- `forge_info` liest nur (`onlyReads`) und erklärt mit `area` allein die Angaben eines Bereichs; `forge_control` ändert.
- Argumente sind **JSON als Text**, kein offenes Objekt: solche Schemata reichen nicht alle Programme an ihr Modell weiter.
- **Sicherheit:** `needsUser` listet, was Regeln lockert oder FORGE beendet (Profil, Sperrliste, Rechte-Modus, geschützter Push, Remote, Telefonnummern). Das und jedes endgültige Löschen bestätigt der Nutzer auf einer Karte, auch in Autonomous: Ein gelesener Text darf das nicht auslösen können. `respond` fehlt, sonst gäbe sich eine Session selbst frei. Neue Bereiche daraufhin prüfen.
- Eine Session kann sich nicht selbst stoppen, schließen, löschen oder beschreiben (`another` in `phone-service.ts`).
- Nicht für Agenten in Worktrees und nicht in Projekten mit `no-network` oder `project-files-only`.

## Dev-Tools
- **Befehl erkennen:** `projects/dev-command.ts`, eine Liste von `FINDERS`, der erste Treffer gilt. Neues Werkzeug: dort einen Eintrag, dazu ein Muster in `own-server.ts`. Docker Compose steht bewusst zuletzt, Compose-Dateien enthalten oft nur die Datenbank.
- **Weitere Prozesse** (`DevService`, `DevToolsConfig.services`): beliebige Befehle neben dem Dev-Server. `DevServerService` führt sie unter `<projekt>#<id>`, alle RPCs `devserver.*` nehmen `service`. Einstellungen gehören dem Hauptprojekt, laufen tut jeder Worktree selbst, mit denselben Ports.
- `dev_settings` ändert alles davon, `dev_control` startet per Name, `all` für alles. Antworten und Karten nennen von Variablen nur die Namen.
- **Sperrliste:** Befehle, die FORGE erst später ausführt, liefen am Shell-Schutz vorbei. `commandsIn` (`sessions/approvals.ts`) prüft deshalb jedes Feld, das auf `command` endet, in allen `mcp__forge__`-Aufrufen. Neue Felder mit Shell-Befehlen so benennen.
- **Anzeige:** `DevServerChip` in der Projektleiste zeigt in jedem Bereich, was läuft oder abgestürzt ist (Wunsch des Besitzers, weil die Bereiche jetzt in einem Menü stecken).

## Eigene Dev-Server der KI
- **Ursache:** `dev_control` gab keine Adresse zurück, und nirgends stand, dass FORGE den Server führt. Jetzt wartet `DevEnvironment.control` bis zu 45 s auf die Adresse (weitere Prozesse 6 s, Worker geben keine aus) oder nennt den Fehler mit Ausgabe.
- `startsDevServer` erkennt den Startbefehl in der Shell, `ApprovalGate.guard` hält ihn **einmal** je Befehl an und verweist auf `dev_control`; derselbe Befehl ein zweites Mal geht durch. Gilt über die Hooks für alle Anbieter. Andere Ordner und eigene Optionen (Port, Konfiguration) sind kein Treffer.

## Gleichstand der Anbieter
`forgeSessionTools` baut die Werkzeuge für alle; `test/forge-control.test.ts` hält fest, dass jeder Anbieter dieselben bekommt. Übrig bleiben nur Unterschiede der Programme selbst (`AGENT_FEATURES`).

## Tests
Im Sidecar **nie `vitest run` ohne Angabe von Dateien**: Das startet auch `test/e2e/` mit den echten Programmen und kostet Kontingent. `pnpm test` schließt sie aus, sonst `--exclude "test/e2e/**"`.
