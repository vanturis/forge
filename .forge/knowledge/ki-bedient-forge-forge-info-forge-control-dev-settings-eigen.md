---
title: "KI bedient FORGE: forge_info, forge_control, dev_settings, eigener Dev-Server, Wissen selbst korrigieren (KnowledgeCare)"
summary: "Wie Sessions jedes Anbieters fast alles in FORGE steuern (über die Telefon-Schicht), warum Claude eigene Dev-Server startete und wie FORGE das abfängt, und wie veraltetes Projektwissen von selbst korrigiert wird."
tags: ["forge-tools","sidecar","agenten","telefon","stolperfalle"]
updated: "2026-12-26T13:12:17.045Z"
---

Gebaut 2026-12-26 auf Wunsch des Besitzers: Die KI soll die nativen FORGE-Funktionen nutzen und so gut wie alles in FORGE steuern können, bei allen Anbietern gleich.

## forge_info und forge_control (`sessions/forge-control.ts`)
- Beide sitzen auf den Werkzeugen des Telefons (`PHONE_TOOLS`, `PhoneService.chatToolset`). Eine neue Funktion, die nach der Projektregel ein Telefon-Werkzeug bekommt, ist damit von selbst auch im Chat steuerbar. Nichts doppelt bauen.
- `forge_info` liest nur (`onlyReads`) und erklärt mit `area` allein die Angaben eines Bereichs; `forge_control` ändert.
- Argumente sind **JSON als Text**, kein offenes Objekt: solche Schemata reichen nicht alle Programme an ihr Modell weiter.
- **Sicherheit:** `needsUser` listet, was Regeln lockert oder FORGE beendet (Profil, Sperrliste, Rechte-Modus, geschützter Push, Remote, Telefonnummern). Das und jedes endgültige Löschen bestätigt der Nutzer auf einer Karte, auch in Autonomous: Ein gelesener Text darf das nicht auslösen können. `respond` fehlt, sonst gäbe sich eine Session selbst frei. Neue Bereiche daraufhin prüfen.
- Eine Session kann sich nicht selbst stoppen, schließen, löschen oder beschreiben (`another` in `phone-service.ts`).
- Nicht für Agenten in Worktrees und nicht in Projekten mit `no-network` oder `project-files-only`.

## Dev-Server
- **Ursache, warum Claude eigene Server startete:** `dev_control` gab keine Adresse zurück, und nirgends stand, dass FORGE den Server führt. Jetzt wartet `DevEnvironment.control` bis zu 45 s auf die Adresse oder nennt den Fehler mit Ausgabe.
- `startsDevServer` (`devtools/own-server.ts`) erkennt den Startbefehl in der Shell, `ApprovalGate.guard` hält ihn **einmal** je Befehl an und verweist auf `dev_control`; derselbe Befehl ein zweites Mal geht durch. Gilt über die Hooks für alle Anbieter. Andere Ordner und eigene Optionen (Port, Konfiguration) sind kein Treffer.
- `dev_settings` setzt Variablen der Test-Umgebung und Befehle. Antworten und Karten nennen nur Namen, nie Werte.

## Wissen selbst korrigieren (`knowledge/care.ts`, Einstellung `knowledgeCare`)
Nach einem Durchlauf, höchstens alle 20 Minuten je Projekt, nicht in Worktrees und nicht, solange eine Session des Projekts arbeitet. Prüfen kostet keine Tokens. Korrigiert wird mit `fixKnowledge` (kleine Aufgabe, also mit jedem Anbieter), bis zu fünf Einträge; was danach noch fehlt, gilt als geprüft. Kommt ein Text auf unter 60 % der Länge zurück, bleibt der alte, und es ist zwei Stunden Ruhe. Im Chat ein Ereignis `automation` mit `action: "knowledge"`, die KI erfährt es mit der nächsten Nachricht.

## Gleichstand der Anbieter
`forgeSessionTools` baut die Werkzeuge für alle; `test/forge-control.test.ts` hält fest, dass jeder Anbieter dieselben bekommt. Übrig bleiben nur Unterschiede der Programme selbst (`AGENT_FEATURES`).

## Tests
Im Sidecar **nie `vitest run` ohne Angabe von Dateien**: Das startet auch `test/e2e/` mit den echten Programmen und kostet Kontingent. `pnpm test` schließt sie aus, sonst `--exclude "test/e2e/**"`.
