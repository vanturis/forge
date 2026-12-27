---
title: "Synchronisierung über GitHub und Einrichtungsassistent"
summary: "Verschlüsselter Abgleich fast aller FORGE-Daten über das private Repo forge-data (Sync-Passwort, Drei-Wege, nur lokal, hart zurücksetzen, Versionen als Backup) und wann Assistent und Sync-Frage kommen. Wichtig bei neuen Einstellungen, Geheimnissen oder Projektfeldern."
tags: ["sync","github","verschluesselung","backup","einstellungen","einrichtung","stolperfalle"]
updated: "2026-12-27T09:02:17.198Z"
---

# Synchronisierung über GitHub und Einrichtungsassistent

## Aufbau
- Sidecar: `packages/sidecar/src/sync/sync.ts` (`SyncService`), `sync/crypto.ts` (scrypt + AES-256-GCM), verdrahtet in `app.ts` (Start nur in der Desktop-App: `sync.start()` im `FORGE_APP_VERSION`-Block; Events über den `emit`-Fan-out `sync.onServerEvent`).
- Repo: `<login>/forge-data` (privat, legt FORGE selbst an; ein öffentliches wird abgelehnt). Eine Datei `forge-sync.json`: Klartext nur `updatedAt`, `device`, `appVersion`, `kdf`; alles andere steckt verschlüsselt in `box`. Items darin flach: `setting:<key>`, `git:identity`, `project:<schlüssel>`, `devtools:<schlüssel>`, `phone:config`, `secret:<name>`, `claude:<pfad unter ~/.claude>` (andere Anbieter mit Präfix, `claude:@codex/AGENTS.md`), `mcp:<server>`, `template:<id>`.
- Zugriff nur über `gh api` (`GitHubService`); FORGE sieht nie ein Token. Schreiben mit blob-sha; geändert in der Zwischenzeit -> `ForgeError CONFLICT` -> neu lesen und mergen (max. 3).
- Zustand pro Rechner in `<dataDir>/sync/state.json` (nicht im Repo): `base` (versiegelt), `localKeys`, `localOnly`.

## Sync-Passwort
- Mindestens 12 Zeichen. Der daraus abgeleitete Schlüssel liegt DPAPI-verschlüsselt im SecretStore als `sync-key` (nicht das Passwort). Der Schlüssel darf nie ins Repo: sonst schützt die Verschlüsselung nichts.
- `sync.setPassphrase`: mit Daten auf GitHub muss es sie öffnen (GCM schlägt sonst fehl), sonst wird es das Passwort des Repos. Status `needs-passphrase`, wenn kein Schlüssel da ist oder der Salt nicht passt (auf anderem PC mit `sync.resetRemote` neu angefangen).
- `sync-key` geht nicht in lokale Backups und wird beim Telefon-Restore nicht gelöscht (`restoreEncrypted(files, keep)` in app.ts).
- Am Telefon bewusst nicht: Passwort eingeben und `resetRemote` (`NOT_ON_PHONE`).

## Was synchronisiert wird
- Einstellungen: alle außer `LOCAL_SETTINGS` in `sync.ts` (Pfade, Einrichtung, Sync-Schalter, Update-Kanal, Anbieter). **Neue Einstellungen werden automatisch synchronisiert**; rechnerspezifische gehören in `LOCAL_SETTINGS`.
- Projekte (ohne Agent-Worktrees und temporäre Chats) mit Einstellungen und Dev-Tools. Schlüssel: `github.com/owner/repo`, sonst Remote-URL ohne Zugangsdaten, sonst `folder:<ordnername>`. Pfade gehen nie ins Repo.
- Telefon: `PhoneService.syncConfig()` ohne `enabled`, `desk.enabled`, `deskToken`, `pinGuard`, `callbacks` (zwei Registrierungen würden beide klingeln, Rückrufe doppelt). `applySyncConfig` verweigert während eines Anrufs; der Eintrag kommt beim nächsten Abgleich.
- Geheimnisse: jeder Name im SecretStore außer `sync-key`.
- Konfiguration der Anbieter: `config/config-files.ts` (`ConfigFiles`, gemeinsam mit dem Backup), MCP-Server aus `~/.claude.json` (pro Server gemergt, Rest der Datei bleibt). Geschrieben werden nur Pfade, die `list` auch nennen würde.
- **Nicht `skills/synced` und `skills/.trash`** (`managedByClaude`): Claude Code füllt den Ordner selbst aus dem claude.ai-Konto (ein Unterordner je Konto) und erneuert ihn laufend. Bis 2026-12-27 glich FORGE ihn mit ab; „Nur auf diesem PC“ zeigte dadurch fast 600 Dateien und der Zustand wuchs auf 8 MB. Alte Einträge fallen beim Lesen weg (`parseItems`, `loadState`), das Repo wird mit der nächsten echten Änderung sauber. Ein PC mit älterer FORGE-Version zeigt die Liste bis zu seinem Update.
- Nie: Chats, Anrufprotokolle, Projektdateien.

## Abgleich
- `mergeItems`: Drei-Wege pro Item gegen `base`; beide geändert -> Repo gewinnt; erster Abgleich (kein base) -> Repo gewinnt, nur lokal Vorhandenes kommt dazu.
- Fehlt ein Item hier, gilt es nur als hier gelöscht, wenn es in `localKeys` war. Projekte anderer PCs erscheinen in `status.available` („Holen“ klont in `defaultProjectDir`, übernimmt Einstellungen und Dev-Tools).
- Auf einem anderen PC entfernt: hier wird nichts gelöscht, das Item kommt in `localOnly` (`status.localOnly` mit Label und projectId). Entscheidung pro Eintrag: `sync.keep` (wieder abgleichen) oder `sync.forceLocal({key})` (hier entfernen; Projekte nur aus FORGE, Ordner bleibt).
- `sync.forceLocal()` ohne key: ganzer PC hart auf GitHub-Stand. Werte von GitHub überschreiben lokale; entfernt wird, was `localOnly` ist oder in `base` stand und auf GitHub fehlt. Neu hier Angelegtes bleibt und geht danach hoch. Legt vorher ein lokales Backup an. Am Telefon nur nach Tastatur-Code (wie Löschen).
- Nicht übernommene Items (Fehler, Telefon im Gespräch): in `base` bleibt der lokale Wert, damit der nächste Abgleich es erneut versucht und nicht den alten Wert hochschiebt.
- Auslöser: Start (3 s), alle 10 min, GitHub-Anmeldung fertig, von Hand, dazu Änderungen (`scheduleCheck()`, `localChanged()`; nur dann `status.pending` und Abgleich 10 s später).
- **Push nur bei Änderung:** Ein Commit entsteht nur, wenn `merged.result` vom entschlüsselten Repo-Stand abweicht (`sameItems` mit `stable()`); der Chiffretext selbst wird nie verglichen (zufälliger IV). Wer neue synchronisierte Daten einführt, darf darin nichts haben, das sich von selbst ändert (Zeitstempel, Zähler, Laufzeitstatus, von anderen Programmen verwaltete Dateien), sonst Commit bei jedem Lauf bzw. Pingpong zwischen PCs. Tests: „only writes when something changed“ und „does not write back and forth once two computers agree“ in `sync.test.ts`.
- Ein Lauf zur Zeit; `exclusive()` für setPassphrase/resetRemote/forceLocal/keep/restoreVersion.

## Backups und Versionen
- Lokale Backups bleiben unverändert (Telefon-Geheimnisse dort DPAPI-verschlüsselt, unabhängig von GitHub).
- Jeder Abgleich mit Änderung ist ein Commit. `sync.versions` = Commits von `forge-sync.json`, `sync.restoreVersion(sha, parts)` holt Teile (BackupPart -> Item-Arten, `PART_KINDS`) eines älteren Stands zurück, nach lokalem Sicherheits-Backup. Danach gehen sie mit dem nächsten Abgleich an alle PCs. Ältere Stände mit einem früheren Sync-Passwort lassen sich nicht öffnen.

## Oberfläche
- Einstellungen → **GitHub** (Section-Id `github`): Konto (`GitHubSettings`), Synchronisierung mit Sync-Passwort, „Nur auf diesem PC“, Projekte von anderen PCs, Hart abgleichen (`SyncSettings.tsx`), Versionen auf GitHub (`GitHubVersions` aus `BackupSettings.tsx`). Alles Neue mit GitHub-Bezug gehört in diesen Reiter.
- Einstellungen → Backup: oben `GitHubBackupStatus` (ob auch auf GitHub gesichert, zuletzt wann, aktuell oder nicht).
- Kopfzeile: `components/layout/SyncButton.tsx` (blaue Wolke), nur bei aktivem Sync; Farbe/Icon über `syncLook()`. Klick öffnet den GitHub-Reiter.
- Nur auf diesem PC: Wolken-Symbol an der Projektkarte (`LocalOnlyBadge`), Hinweis im Projekt (`LocalOnlyBanner`).

## Einrichtungsassistent und Sync-Frage (Desktop)
- `components/setup/SetupWizard.tsx`: öffnet sich, solange `settings.setupDone` false ist (oder `ui.setupWizard`, Palette „Einrichtungsassistent öffnen“). GitHub + Sync ist vorausgewählt, wenn `sync.probe` Daten findet; `useEnableSync`: erst `sync.setPassphrase`, dann `syncEnabled`, dann `sync.now`.
- Migration in `db.ts`: Datenbanken mit Projekten, Sessions oder Einstellungen (außer `knownModels`) bekommen `setupDone = true`.
- `components/setup/SyncPrompt.tsx`: einmal für eingerichtete Installationen mit `syncAsked = false`.
- Tests: `packages/sidecar/test/sync.test.ts` (zwei simulierte PCs, `FakeGitHub` mit Commits und `writes`-Zähler, `kdfN: 1024` für schnelle Schlüssel), `apps/desktop/src/components/setup/SetupWizard.test.tsx`, `components/settings/SyncLocalOnly.test.tsx`, `components/layout/SyncButton.test.tsx`.
