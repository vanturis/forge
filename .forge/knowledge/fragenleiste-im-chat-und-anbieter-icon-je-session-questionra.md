---
title: "Fragenleiste im Chat, Anbieter-Icon je Session, Session in der Leiste (QuestionRail, SessionMark, SESSION_CHIP)"
summary: "Leiste mit den eigenen Fragen am rechten Chatrand, Original-Logos der Anbieter vor jeder Session, Platz von Session-Name und Drei-Punkte-Menü in der Projektleiste; vor Änderungen an Session-Listen, SessionBar oder SessionThread lesen."
tags: ["chat","ui","sessions","agenten","konvention","preview"]
updated: "2026-12-23T23:15:46.513Z"
---

# Anbieter-Icon je Session (Wunsch des Besitzers, 2026-12-24)
- Das Zeichen dessen, der eine Session führt, steht **überall** vor dem Titel, auch bei Claude Code. Neue Session-Listen nehmen `SessionMark` aus `lib/agents.tsx`.
- **Nur Original-Logos**, nichts nachzeichnen: Claude, Codex und Antigravity liegen als SVG in `assets/providers` (aus `@lobehub/icons-static-svg`), gezeichnet von `ProviderLogo`/`AgentMark`. `ClaudeMark` gibt es nicht mehr.
- Stolperfalle: `session.agent` fehlt bei Claude Code. `s.agent && <AgentMark>` lässt Claude deshalb still weg.
- Im Tagesbericht ist `agent` ein Boolean (paralleler Agent), der Anbieter heißt dort `lead`.

# Session in der Projektleiste (Vorgaben vom selben Tag, gehen dem Eintrag zum Shell-Redesign vor)
- Der Session-Name ist bewusst kleiner als die 36-px-Bedienelemente: 28 px, `text-small`, ohne Kasten (`SESSION_CHIP` in `SessionBar.tsx`).
- Das Drei-Punkte-Menü steht rechts, **links vom Profil** (eigener Slot `menu` in `bar-slots.tsx`). Nie zwischen Profil und „Neu“.

# Fragenleiste (Vorbild T3 Code)
- `components/workspace/QuestionRail.tsx`: ein Strich je Frage, Vorschau beim Zeigen, Klick springt über `focusEvent` (lädt ältere Seiten nach). Nur in der Ansicht „Alles“ und ab zwei Fragen.
- Sie steht **rechts** neben dem Scrollbalken. Links war sie dem Besitzer zu eng. Damit nichts zusammenstößt, haben die Zeilen im Chat und `PendingMessages` rechts `pr-9` statt `px-6`.
- Mausrad über der Leiste: von Frage zu Frage, Start beim Strich unter der Maus (erste Raste springt dorthin), nach der letzten Frage ans Ende des Chats. Kleine Mausbewegungen setzen den Start nicht zurück.
- Geladene Fragen kommen aus den Chat-Items, ältere über `sessions.questions` (nur wenn `hasOlder`). Beide Seiten zählen gleich: ohne `source: "auto"`, Antwort = letzter Text des Hauptgesprächs. Änderungen in `questionsOf` und `sidecar/src/sessions/session-questions.ts` zusammen machen.
- Die Leiste hört selbst auf das Scrollen (`visibleQuestions` in ChatPanel), damit der Verlauf dafür nicht neu gerendert wird.
- Sprungrahmen: Nutzer-Nachrichten sind breiter als ihre Zeile (`-mx-3`), deshalb liegt der Rahmen dort auf `[data-message-box]` (`HIGHLIGHT` in ChatPanel).
- Einstiege: Rechtsklick im Chat, Befehlspalette (`chat-question-previous`, `chat-question-next`) über `questionStepper(sessionId)`. Am Telefon bewusst ausgenommen (`phone/coverage.ts`).

# Ansehen ohne echte Daten
Brücke wie in `vite.readme.config.mjs` (`apps/desktop/node_modules/.cache/forge-preview`), aber mit eigenem Port und Datenordner und dem Sidecar über `tsx src/index.ts` statt `dist`: dann ist kein Build nötig. Sessions per `Db.insertSession` und `appendEvent` anlegen; mehr als 2.000 Ereignisse prüfen das Nachladen.
