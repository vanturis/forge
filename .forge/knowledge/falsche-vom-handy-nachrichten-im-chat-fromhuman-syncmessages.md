---
title: "Falsche „Vom Handy“-Nachrichten im Chat (fromHuman, isInjected, syncMessages, isCompactSummary, INJECTED_PREFIXES)"
summary: "Woran FORGE echte Nachrichten aus der Claude-App erkennt (origin human) und warum früher Texte von Claude Code als „Vom Handy“ im Chat landeten."
tags: ["chat","sessions","sdk","sidecar","stolperfalle"]
updated: "2026-12-27T18:32:54.486Z"
---

Regel: „Vom Handy“ (`source: "remote"`) ist nur, was Claude Code mit `origin: { kind: "human" }` kennzeichnet. Unbekanntes bleibt weg. Einzige Ausnahme ohne `origin`: Echos von Slash-Befehlen (`<command-name>`).

## Zwei Wege in `packages/sidecar/src/sessions/remote-bridge.ts`
- `handleInput`: Replay-Echos im Stream.
- `syncMessages`: Startet die CLI selbst einen Durchlauf (z. B. weil eine Hintergrundaufgabe fertig ist) und kommt kein Echo, liest FORGE am Durchlaufende das Transkript und übernimmt Nachrichten nach der letzten bekannten uuid. Das fängt auch Echos auf, die ohne `origin` kamen.

## Vorfall 2026-12-27
Früher galt alles ohne `origin` als Mensch, bekannte Ausnahmen wurden am Text erkannt. So stand die Zusammenfassung nach dem Komprimieren („This session is being continued …“) über `syncMessages` als „Vom Handy“ im Chat. `getSessionMessages` (SDK 0.3.358) liefert sie als `type: "user"` ohne `origin`, mit `isCompactSummary` und `is_meta` (nicht in den SDK-Typen). Auswertung echter Transkripte: 23 von 23 echten Handy-Nachrichten hatten `origin.kind = "human"`, 0 von 19 Zusammenfassungen.

## Zu beachten
- `isInjected` (Markierungen und Textanfänge) ist die lockere Prüfung für `importHistory` (`lifecycle.ts`): Alte, von Menschen getippte Nachrichten haben dort kein `origin`.
- Andere Anbieter: `outsideMessage` (`agents/agent-session.ts`) setzt `origin` selbst.
- `INJECTED_PREFIXES` (`apps/desktop/src/components/workspace/chat-items.ts`) blendet solche Texte nur noch in schon gespeicherten Ereignissen aus.

Was die CLI im Stream schickt: [[slash-befehle-im-cli-stream-compact-cost-context]].
