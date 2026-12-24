---
title: "Anbieter in laufender Session wechseln (sessions.setAgent, switchAgent, agent.switched, left_conversations)"
summary: "Wie eine Session von Claude zu Codex oder Antigravity und zurück wechselt, wie der Verlauf mitgeht und was über den Wechsel hinweg nicht geht. Vor Änderungen an lifecycle.ts, history.ts, Verzweigen, Bearbeiten oder Zurücksetzen lesen."
tags: ["agenten","sessions","sidecar","chat","telefon","stolperfalle"]
updated: "2026-12-24T13:53:37.761Z"
---

# Anbieter in laufender Session wechseln

Wunsch des Besitzers, 2026-12-24: Das Modell-Menü wechselt auch in einer begonnenen Session zwischen Claude Code und den anderen Anbietern.

## Einstiege
- **Nur die Modellauswahl unten rechts** (`ModelMenu.tsx`), dazu Befehlspalette und Telefon (`session_settings` mit `led_by`). Einträge „Weiter mit …“ in Session-Menüs und Rechtsklick hat der Besitzer ausdrücklich abgelehnt.
- Effort ist dort ein Untermenü wie „Ältere Modelle“, mit der aktuellen Stufe als Hinweis (ebenfalls sein Wunsch).

## Ablauf
- `SessionService.setAgent` lehnt ab, solange die Session arbeitet (auch Hintergrundaufgaben, Tests, Auto-Commit). `SessionLifecycle.switchAgent` prüft zuerst, ob das neue Programm startbereit ist, beendet dann das alte und schreibt das Ereignis `agent.switched`. Gestartet wird erst mit der nächsten Nachricht.
- Ein geplantes automatisches Weitermachen wird abgebrochen: Es wartete auf das Limit des vorigen Anbieters.
- Modell und Effort kommen aus den Vorgaben des neuen Anbieters, Fast Mode geht aus, der Kontextwert wird geleert.

## Wie der Verlauf mitgeht
- Neues Programm ohne eigenes Gespräch: ganzer Verlauf als Text (`replayText`, höchstens 120.000 Zeichen). Codex und Antigravity holen ihn selbst (`AgentSession.connect`), Claude bekommt ihn über `TurnHost.unread` / `takeUnread` vor der Nachricht.
- Zurück zu einem früheren Anbieter: Er setzt sein altes Gespräch fort (Tabelle `left_conversations`) und bekommt nur, was seit `since` passiert ist.
- Hat ein Edit inzwischen etwas zurückgenommen, das im alten Gespräch noch steht, wird es nicht fortgesetzt, sondern neu begonnen.
- `noteBehind` rechnet bei jedem Start neu aus den Ereignissen, ob noch etwas fehlt. Es gibt dafür bewusst keinen gespeicherten Zustand.

## Stolperfallen
- `claudeSessionId` gehört immer nur zum aktuellen Anbieter. Wer ein Gespräch sucht (Bilder, Subagenten, Löschen, Archiv, Liste der Terminal-Sessions), muss auch `left_conversations` ansehen (`claudeConversations`).
- Bearbeiten und Verzweigen vor dem letzten Wechsel: Das aktuelle Programm kennt die Nachricht nicht, deshalb neues Gespräch mit Verlauf als Text.
- Dateien zurücksetzen geht nicht über einen Wechsel hinweg: Checkpoints (Claude) und Snapshots (andere) decken nur die Durchläufe eines Anbieters ab, sonst käme nur die Hälfte zurück.
- Im Chat gehört jede Zeile dem, der damals führte: `switchesOf` und `leadAt` in `chat-items.ts`, nicht `session.agent`.
- Tests, die die Datenbank auf eine alte `user_version` zurückstellen, müssen neuere Tabellen löschen. Sonst scheitert die Migration, und zu sehen ist unter Windows nur `EPERM` beim Aufräumen des Temp-Ordners (`usage-stats.test.ts`).

## Geprüft
Am 2026-12-24 mit den echten Programmen (Claude Code, Codex 0.180.0): Claude, Codex, zurück zu Claude, Verlauf in beide Richtungen vorhanden. Mit Antigravity nicht ausprobiert.
