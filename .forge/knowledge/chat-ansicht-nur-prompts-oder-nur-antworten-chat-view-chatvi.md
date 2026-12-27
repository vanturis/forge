---
title: "Chat-Ansichten: Fokus-Modus, nur Prompts, nur Antworten (chat-view, focus-items, view-morph, focusChat)"
summary: "Wie der Fokus-Modus (nach T3 Code) und die gefilterten Ansichten des Chats aufgebaut sind, wo der Zustand liegt und wie der Morph beim Wechsel läuft; vor Änderungen an SessionThread oder Chat-Items lesen."
tags: ["chat","ui","einstellungen","stolperfalle"]
updated: "2026-12-27T08:59:25.450Z"
---

## Ansichten (`components/workspace/chat-view.tsx`)
`ChatView` = all | focus | prompts | answers. „Alles“ und „Fokus“ sind ein **Modus**: Einstellung `focusChat` (Standard aus), gilt für alle Sessions, geändert über `chooseChatView`. Die übrigen sind ein kurzer Blick auf eine Session (Card-State-Store, bis zum Neustart).

Einstiege: ein Knopf `FocusToggle` in der Projektleiste (Rechtsklick: alle Ansichten), Menü „⋯“, Rechtsklick im Chat, Palette, macOS-Menü (`app-menu.ts`), Einstellungen, Telefon (`focusChat`). Das Chat-Fenster hat kein „⋯“ und behält deshalb die Reihe `ChatViewToggle`.

Vom Besitzer abgelehnt und am 2026-12-27 entfernt: die Ansicht „Datei“, die statt des Verlaufs die zuletzt bearbeitete Datei zeigte. Nicht wieder einbauen.

## Fokus-Modus (Vorbild T3 Code, Auftrag des Besitzers)
- Kein Code, keine Diffs: Text, Bilder, Arbeit als eine Zeile je Gruppe. `focus-items.ts` bildet die Zeilen (`focusItems`, `workLabel`, `workSummary`), `FocusRows.tsx` zeichnet sie. Fertige Durchläufe falten sich hinter „Hat … gearbeitet“.
- Fragen, Pläne, Freigaben und Fehler bleiben immer sichtbar (`hasOwnCard`, `alwaysShown`).

## Morph beim Wechsel (`view-morph.ts`)
Eigene FLIP-Bewegung mit WAAPI über `data-morph` (Schlüssel aus `morphKeys`), nicht View Transitions: der Verlauf ist virtualisiert, Zeilen entstehen und vergehen. Für Seitenwechsel gilt dagegen `lib/page-morph.ts`.

## Sprünge
Suche, Strg+F und „Im Verlauf zeigen“ schalten zuerst auf „all“, weil ein Treffer in einer ausgeblendeten Zeile liegen kann.

## Subagenten (`AgentPanel.tsx`, `agent-runs.ts`)
Leiste rechts neben dem Chat, jeder Subagent genau einmal; bis zu drei mit Neuigkeiten stehen offen (`pickStage`). Ist sie offen, lässt `WorkingIndicator` seine Liste weg, sonst steht alles doppelt. In schmalen Fenstern liegt sie über dem Chat und endet über der Eingabe (`--dock`).

Vom Besitzer abgelehnt: ein „Leitstand“ mit Kacheln, Puls und Robotern („viel zu AI“) und ein Dialog mit Textspalten nebeneinander („ganz schlimm“, viel Leere, Namen doppelt).

Zuordnung im Sidecar: Setzt eine neue Session einen Subagenten aus der vorigen fort, ordnet `startedAgents(events)` (`sessions/task-message.ts`) die Zeilen dem ursprünglichen Agent-Aufruf zu. Früher falsch gespeicherte Zeilen bleiben beim SendMessage-Aufruf.
