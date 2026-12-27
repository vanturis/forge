---
title: "Tokens pro Sekunde: jede Claude-Abfrage muss in den TokenMeter"
summary: "Was eine neue SDK-Abfrage (query) im Sidecar tun muss, damit sie in der Anzeige „Ausgabe … Token/s“ und im Verbrauch mitzählt."
tags: ["tokens","sdk","sidebar","stolperfalle"]
updated: "2026-12-27T12:46:45.353Z"
---

- **Neue `query(...)`-Aufrufe** müssen jede Nachricht mit `tokenMeter.observe(meterKey("…"), msg)` melden und am Ende `tokenMeter.forget(key)` aufrufen (`packages/sidecar/src/claude/token-meter.ts`), sonst fehlt ihr Verbrauch in der Anzeige und im Tagesbericht.
- Bei Streams wird aus der Länge der Deltas geschätzt (4 Zeichen = 1 Token), `message_delta.usage.output_tokens` korrigiert auf den echten Wert. Ohne Stream zählen `assistant`-Nachrichten je message.id einmal, notfalls `result.usage`.
- Transport ist das Ereignis `tokens.rate`, nur bei Änderung, etwa jede Sekunde, zuletzt 0. Bewusst kein RPC, damit nichts nachfragen muss.
