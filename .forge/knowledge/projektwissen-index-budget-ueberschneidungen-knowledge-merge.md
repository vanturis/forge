---
title: "Projektwissen: Schalter je Projekt, was gespeichert wird, Index, Zusammenführen (knowledgeEnabled, knowledge_merge)"
summary: "Warum nur Entscheidungen und Stolperfallen gespeichert werden, wie der Schalter je Projekt wirkt, wie der Start-Index gekürzt wird und wie Überschneidungen erkannt und zusammengeführt werden."
tags: ["wissen","forge-tools","sidecar","kontext","konvention","stolperfalle"]
updated: "2026-12-27T12:46:29.087Z"
---

## Was hineingehört (Entscheidung des Besitzers, 2026-12-27)
Nur **Entscheidungen mit Begründung** und **Stolperfallen mit Lösung**. Kein Aufbau, keine Dateilisten, keine Abläufe, die im Code oder in CLAUDE.md stehen. Grund: 64 von 115 Einträgen hatte in 20 Tagen niemand gelesen, 256 von 563 Commits fassten das Wissen an. Die Pflicht, bei jeder Änderung den Eintrag nachzuziehen, ist gestrichen. Falsches wird weiter berichtigt.

Der Vorteil gegenüber dem Gedächtnis von Claude Code: Das Wissen liegt im Repository und gilt für Team und alle Anbieter.

## Schalter je Projekt (`Project.knowledgeEnabled`, Standard an)
- Aus heißt: Sessions bekommen weder Index noch Werkzeuge, die automatische Pflege läuft nicht. Die Dateien bleiben, der Reiter „Wissen“ bleibt lesbar und bietet das Einschalten an.
- Die Werkzeugliste entsteht beim Start einer Session. Umschalten wirkt deshalb erst in neuen Sessions.
- Worktrees folgen ihrem Hauptprojekt.

## Index beim Start
Budget `INDEX_MAX_CHARS`. Passt er mit Zusammenfassungen nicht hinein, bekommt jeder Eintrag nur Titel und Tags, danach fallen die ältesten heraus. Titel und Tags sind deshalb das Suchwerkzeug: Code-Namen in Klammern, vorhandene Tags wiederverwenden.

## Überschneidungen
- Maß ist die **Überdeckung** des kürzeren Eintrags, nicht Kosinus: Eine kurze Notiz zu einem Thema, das ein langer Eintrag abdeckt, kommt im Kosinus nur auf 0,2 bis 0,3. Echte Dubletten liegen bei 0,7, verschiedene Einträge höchstens bei 0,40, Schwelle 0,55 (gemessen 2026-10-14).
- `knowledge_save` blockiert deswegen nicht, sondern hängt einen Hinweis an.

## Zusammenführen
- Der Nutzer wählt nichts aus (Wunsch 2026-10-15): Die KI plant Gruppen anhand von Titel, Zusammenfassung und Gliederung, nicht der vollen Texte, das kostete ein Vielfaches.
- Modell für Plan und Entwurf ist `sonnet`, nicht Haiku: Es darf nichts verloren gehen.
- `mergePlan` und `mergeDraft` müssen in `LONG_METHODS` stehen (`apps/desktop/src/lib/rpc.ts`), sonst bricht der Desktop nach 120 s ab.
- `knowledge_merge` läuft ohne Rückfrage, `knowledge_delete` nicht: Beim Zusammenführen bleibt das Wissen erhalten.

## Test-Falle
`beforeEach(() => callMock.mockReset())` gibt den Mock zurück, Vitest ruft ihn als Aufräum-Funktion auf. Den Körper in geschweifte Klammern setzen.
