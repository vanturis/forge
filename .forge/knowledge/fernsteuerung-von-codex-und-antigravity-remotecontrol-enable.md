---
title: "Fernsteuerung von Codex und Antigravity (remoteControl/enable, ChatGPT-App, agy remote-control): Stand der Prüfung"
summary: "Was Codex und Antigravity an Remote Control mitbringen, wie FORGE es anbinden könnte und was daran noch ungeprüft ist. Vor einer Umsetzung lesen."
tags: ["sessions","agenten","telefon","sidecar","codex"]
updated: "2026-12-23T19:51:42.249Z"
---

Stand 2026-12-23. Nur gelesen, nichts eingeschaltet und nichts umgesetzt.

# Codex 0.180.0
- `codex remote-control start|stop|pair` (als experimentell markiert) und im Protokoll von `codex app-server`: `remoteControl/enable` (`ephemeral`), `disable`, `status/read`, `pairing/start` (liefert `pairingCode`, mit `manualCode` auch einen Code zum Abtippen, und `expiresAt`), `pairing/status`, `client/list`, `client/revoke`, Ereignis `remoteControl/status/changed`. `status/read` antwortet auch über FORGEs Weg (stdio, `experimentalApi: true`).
- Gegenstelle ist die ChatGPT-App (iOS, Android): Nachrichten schicken, lenken, Befehle freigeben, Diffs ansehen.
- Die Doku von OpenAI beschreibt die Einrichtung nur über die ChatGPT-Desktop-App (macOS, Windows) und sagt, aus der CLI gehe sie nicht. Die Methoden oben stehen dort nicht. Risiko: kann sich jederzeit ändern.
- Der Zugang gilt für den **ganzen Rechner** (`installationId`, `serverName` = Rechnername), nicht je Session. FORGE startet heute je Session einen eigenen `app-server`: Mehrere Prozesse mit derselben Kennung würden sich vermutlich gegenseitig verdrängen. Nötig wäre ein gemeinsamer `app-server` für alle Codex-Sessions.

# Antigravity 1.6.3
- `agy --remote-control` oder `/remote-control` in einer Terminal-Session (gilt für diesen Prozess) und `agy remote-control start` (Dienst für den ganzen Rechner, geplante Aufgabe unter Windows). Gegenstelle: Antigravity-App (Android 14+, iOS 26+) und Web-Dashboard mit demselben Google-Konto. `pair` nur für Business.
- FORGE führt Sessions über `agy acp`. Dafür nennt weder die Hilfe noch die Doku eine Fernsteuerung. Ob solche Gespräche im Dienst auftauchen, ist offen.

# Reihenfolge, falls umgesetzt
1. Codex: Probe mit einem gemeinsamen `app-server`, `remoteControl/enable` mit `ephemeral`, einem echten Handy. Klären: Tauchen von FORGE gestartete Gespräche auf, kommen Nachrichten vom Handy als Ereignisse bei FORGE an, wer beantwortet Freigaben (die Sperrliste muss weiter greifen)?
2. Erst danach Oberfläche: `hasRemoteControl()` in `packages/protocol/src/providers.ts`, `RemoteBridge`, Telefon.
3. Antigravity erst, wenn ACP es kann.
Einschalten öffnet den Rechner für Fernzugriff: nur mit Zustimmung des Besitzers testen.
