---
title: "Temporärer Chat (tmp, eigener Ordner je Chat, ohne Memory, isTmpChat, 30 Tage)"
summary: "Aufbau temporärer Chats ohne Projekt: Kennzeichnung, Trennung vom Kontext früherer Chats, Löschen nach 30 Tagen. Vor Änderungen an Session-Start, Projektlisten, Kopfzeile oder Aufräumen lesen."
tags: ["sessions","projekte","ui","telefon","chat","kontext"]
updated: "2026-12-27T08:59:25.497Z"
---

## Temporärer Chat
Name in der UI: **„Temporärer Chat“** (EN „Temporary chat“). Bis 2026-11-09 hieß er „Schneller Chat“; der Besitzer wollte die Umbenennung. Ein temporärer Chat ist eine normale Session in einem versteckten Projekt im Unterordner `tmp`, ohne Git und ohne Agenten. So gelten Chat, Rechtsklick, Suche und Telefon ohne Sonderwege.

- Ort: `<defaultProjectDir>/tmp`. Ist kein Ordner für neue Projekte festgelegt, `<dataDir>/tmp` im Datenordner von FORGE (Wunsch des Besitzers, 2026-11-14: Start auch ohne festgelegten Ordner). `ProjectManager` bekommt den Datenordner als fünften Konstruktor-Parameter; nur ohne beides kommt VALIDATION mit `projectsDirFirst` (betrifft nur Tests).
- Wird der Ordner später festgelegt oder geändert, entsteht dort ein zweites tmp-Projekt. Das alte bleibt mit seinen Chats bestehen und wird vom Aufräumen geleert. Mehrere tmp-Projekte sind also normal: Alles prüft den Tag, nicht eine feste Projekt-ID.
- Sidecar: `ProjectManager.tmpChat()` legt Ordner und Projekt beim ersten Aufruf an, RPC `projects.tmpChat`, Telefon-Werkzeug `temp_chat`.
- Markierung über den Tag `TMP_CHAT_TAG` (`tmp-chat`), Prüfung immer mit `isTmpChat(p)` aus `@forge/protocol` (verträgt fehlendes `tags`, viele Test-Fixtures haben keins). Bewusst keine DB-Spalte.
- Projektname setzt FORGE: `nameTmpChats()` beim Start benennt das Projekt in der aktuellen Sprache um (alte Builds: „Schnelle Chats“).
- Liegt in dem Ordner schon ein eigenes Projekt des Nutzers, wird es benutzt und nicht umgetaggt.
- Versteckt durch `splitProjects` (Sidebar-Zähler, Projekte-Seite, Bericht, Gruppen). `projects.list` enthält das Projekt weiter, sonst fehlt es bei `groupOf` und in der Palette. Der Sync überspringt es, weil der Pfad rechnerspezifisch ist.

## Ohne Kontext früherer Chats („Ghost-Chat“, Wunsch des Besitzers 2026-12-16)
Vorher wusste ein neuer temporärer Chat, was frühere besprochen hatten. Ursache: alle liefen im selben Ordner `tmp`, und Claude Code legt seine Auto-Memory pro Ordner an (`~/.claude/projects/<ordner>/memory/`); dazu sah Claude die Dateien früherer Chats und hatte FORGEs Projektwissen-Werkzeuge. Seitdem:
- **Eigener Ordner je Chat**: `SessionLifecycle.start` setzt `cwd` auf `<tmp>/chat-<erste 8 Zeichen der Session-ID>` (`tmpChatDir` in `sessions/lifecycle.ts`). Fork und Fortsetzung (handoff) übernehmen den Ordner, sie setzen dasselbe Gespräch fort. Alte Chats von vor der Änderung behalten `tmp` selbst als cwd.
- **Auto-Memory aus**: Option `autoMemory: false` in `StartOptions` → `settings.autoMemoryEnabled = false` beim SDK (`claude/runtime.ts`), gesetzt für alle Sessions mit dem Tag.
- **Kein Projektwissen, keine Dev-/Vorschau-Werkzeuge**: `forgeSessionTools` ruft `projectTools` für temporäre Chats nicht auf (gespeichertes Wissen hätte jeden späteren Chat erreicht). notify, usage_status, daily_report, list_projects bleiben.
- Die `cwd`-Notiz in der `SessionBar` (Ordner weicht vom Projekt ab) ist für temporäre Chats aus.
- Die globale `~/.claude/CLAUDE.md` des Nutzers gilt weiter (Vorgaben, kein Chat-Wissen).

### Oberfläche (Wunsch des Besitzers: keine Projekteinstellungen, deutlich als temporär erkennbar)
- `workspaceTabsFor` liefert nur `["chat"]`. `WorkspaceView` blendet Reiterleiste, rechte Seitenleiste und unteres Panel aus.
- `WorkspaceHeader` hat einen eigenen Zweig: `TempChatIcon`, Name, nur Split und Remote, kein Stern, keine Tags, kein Rechteprofil.
- Kennzeichnung rechts: `TempChatBadge` („Temporär“, Tooltip mit Hinweis) in der `SessionBar` und in der unteren Leiste des `Composer`. Leerer neuer Chat zeigt eigenen Text (`t.workspace.tempChat.newBody`, nennt den Start ohne frühere Chats). Sidebar-Baum zeigt `TempChatIcon` statt Projektbild.
- Palette: Für den temporären Chat fehlen Wissen, Terminal und Panels, Profile, Projekteinstellungen, Git, Gruppe und Tags (`addProjectSettings` wird übersprungen).
- Einstieg: Symbol `MessageSquareDashed` neben „Geöffnet“ in der Sidebar, Strg+Umschalt+N, Palette `temp-chat`, macOS-Menü.

## Löschen nach 30 Tagen (Wunsch des Besitzers, 2026-11-09)
`projects/tmp-chat-cleanup.ts`, gestartet in `app.ts`: erster Lauf 60 s nach dem Start, dann alle 6 Stunden.
- Löscht Sessions (mit Transkript), deren `updatedAt` älter als 30 Tage ist und die keinen laufenden Prozess haben.
- Löscht Einträge der obersten Ebene im tmp-Ordner, wenn die neueste Änderung darin (mtime, ctime, birthtime, rekursiv) älter als 30 Tage ist. Punkt-Ordner (`.claude`, `.forge`) bleiben, ebenso der `chat-…`-Ordner jeder Session, die bleibt (ein Chat ohne Dateiänderungen lässt seinen Ordner sonst alt aussehen, und das Fortsetzen scheiterte an `cwdGone`). Läuft eine Session im Projekt, wird der Ordner in diesem Lauf nicht angefasst.
- Nur Projekte mit Tag UND Ordnername `tmp`: Den Tag kann man von Hand tippen, ohne die Namensprüfung würde das ein echtes Projekt leeren. Deshalb heißt auch der Ordner im Datenordner `tmp`.
