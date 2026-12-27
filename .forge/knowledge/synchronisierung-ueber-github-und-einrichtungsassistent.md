---
title: "Sicherung und Sync: eine Seite, Abgleich über GitHub, Einrichtungsassistent (SyncService, BackupPage, LOCAL_SETTINGS)"
summary: "Warum Sicherung und Sync eine Seite sind, wie der verschlüsselte Abgleich über das Repo forge-data entscheidet und was bei neuen Einstellungen, Geheimnissen oder Projektfeldern schiefgehen kann."
tags: ["sync","github","verschluesselung","backup","einstellungen","einrichtung","stolperfalle"]
updated: "2026-12-27T12:45:19.941Z"
---

## Eine Seite (Entscheidung des Besitzers, 2026-12-27)
Einstellungen, „Sicherung und Sync“ (`pages/BackupPage.tsx`, Section `backup`): Sicherung auf diesem PC, darunter der freiwillige Abgleich, darunter **eine** Liste früherer Stände von PC und GitHub. Vorgabe: leicht verständlich, Sync bleibt optional. Die Seite GitHub enthält nur noch Konto und Git-Name. Links zum Sync gehen auf `openSettings("backup")`.

## Sync-Passwort
- Der abgeleitete Schlüssel liegt verschlüsselt im SecretStore als `sync-key`. Er darf nie ins Repo und nicht in lokale Backups, sonst schützt die Verschlüsselung nichts.
- Ältere Stände mit einem früheren Passwort lassen sich nicht öffnen.

## Was abgeglichen wird
- **Neue Einstellungen werden von selbst synchronisiert.** Rechnerspezifische (Pfade, Einrichtung, Update-Kanal, Anbieter) gehören in `LOCAL_SETTINGS`.
- Neue Projektfelder optional anlegen: Fehlt das Feld (ältere Version), bleibt der lokale Wert. `knowledgeEnabled` steht nur darin, wenn es aus ist.
- Nie: Chats, Projektdateien, Ordnerpfade.
- **Nicht `skills/synced` und `skills/.trash`:** Claude Code füllt sie selbst und erneuert sie laufend. Bis 2026-12-27 glich FORGE sie ab, „Nur auf diesem PC“ zeigte fast 600 Dateien.
- Einträge entfernter Funktionen (Telefon, Vorlagen) aus älteren Versionen übergeht `isRetired`.

## Wie entschieden wird
- Drei-Wege-Vergleich je Eintrag. Beide Seiten geändert: das Repo gewinnt. Erster Abgleich: das Repo gewinnt, nur lokal Vorhandenes kommt dazu.
- Auf einem anderen PC entfernt: hier wird nichts gelöscht, der Eintrag gilt als „nur auf diesem PC“ und der Nutzer entscheidet.
- `forceLocal()` ohne Schlüssel setzt den ganzen PC auf den GitHub-Stand, nach einer lokalen Sicherung.
- Nicht übernommene Einträge behalten in `base` den lokalen Wert, damit der nächste Abgleich es wieder versucht und nicht den alten Wert hochschiebt.
- **Commit nur bei Änderung:** Verglichen wird der entschlüsselte Inhalt, nie der Chiffretext. In synchronisierte Daten darf nichts, was sich von selbst ändert (Zeitstempel, Zähler, Laufzeitstatus), sonst schreiben zwei PCs endlos hin und her.

## Einrichtung
Der Assistent öffnet sich, solange `setupDone` falsch ist. Eine Migration setzt es für Datenbanken mit Inhalt. Tests: `sync.test.ts` simuliert zwei PCs, `kdfN: 1024` hält die Schlüssel schnell.
