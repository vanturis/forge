---
title: "Absturz von FORGE untersuchen (Exit-Code 0x86, sidecar-crash.json, listTaskEvents, PcaGeneralDb0.txt, AppHang)"
summary: "Spuren eines Absturzes von FORGE oder Hintergrunddienst, bekannte Fälle und Speicherregeln für große Sessions; lesen bei Abstürzen und vor neuen Abfragen auf events."
tags: ["sidecar","windows","stolperfalle","sessions","performance"]
updated: "2026-12-27T11:01:26.707Z"
---

## Wo die Spuren liegen
- `%LOCALAPPDATA%\de.vanturis.forge\run\sidecar-crash.json`: Bericht von Node bei einem fatalen Abbruch (`header.trigger`, z. B. OOMError, dazu JS-Stack und Heap). Gesetzt in `packages/sidecar/src/index.ts`, ohne Umgebungsvariablen. `excludeNetwork` nicht dazusetzen: Im Test standen dann trotz `excludeEnv` wieder Umgebungsvariablen im Bericht.
- Daneben `sidecar.log`, vom Lauf davor `sidecar.old.log` (stderr).
- `C:\Windows\appcompat\pca\PcaGeneralDb0.txt` (UTF-16, Zeiten in UTC): Exit-Codes. `node.exe ... 0x86` (134) heißt, Node hat selbst abgebrochen. Im Windows-Ereignisprotokoll steht davon nichts.
- Ereignisprotokoll Anwendung, `AppHangB1`: das Fenster hing.
- `forge.db`, Tabelle `events`: der letzte `ts` (UTC) zeigt den Zeitpunkt.

## Bekannte Fälle
- 22.12.2026 18:00 und 27.12.2026 02:26 (2.0.94-dev): Sidecar mit 0x86 beendet, beide bei Sessions mit vielen Subagenten. Auslöser nicht belegt, stderr ging verloren; voller Heap vermutet (Grenze 4288 MB).
- 26.12.2026 16:30: Fenster hing, anderer Fall.

## Speicher bei großen Sessions
Eine Session kann 170.000 Tool-Ereignisse mit 475 MB haben, fast alle von Subagenten. `tool.use` und `tool.result` deshalb nie ohne Grenze über `listEventsOfTypes` laden (1,1 GB, 4 s Stillstand), sondern in `persistence/db.ts`:
- `listTaskEvents`: Subagenten und Hintergrundbefehle (79 MB, 1,3 s). `everyAnswer` durchsucht alle Antworttexte und braucht mehrere Sekunden; nur als Rückfall in `messageTask`.
- `listHistory`: Gespräch für einen anderen Anbieter, ohne Tool-Aufrufe der Subagenten.
- `listNewestOfTypes`: die neuesten n Ereignisse bestimmter Typen.
- Ausnahme: `planTests` lädt beide Typen, aber nur ab `toolSeq`.
- Transkripte: `getSessionMessages` bei 1 GB rund 80 MB RSS, `getSubagentMessages` bei 418 MB rund 900 MB.
