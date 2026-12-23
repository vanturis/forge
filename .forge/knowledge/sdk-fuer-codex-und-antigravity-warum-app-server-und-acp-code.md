---
title: "SDK für Codex und Antigravity? Warum app-server und ACP (codex-sdk, google-antigravity, Hintergrundbefehle)"
summary: "Gibt es ein Gegenstück zum Claude Agent SDK? Prüfung vom 2026-12-23: Die offiziellen SDKs können weniger als die Protokolle, die FORGE nutzt. Dazu gemessenes Verhalten von Hintergrundbefehlen in Codex."
tags: ["agenten","sdk","codex","sidecar","stolperfalle"]
updated: "2026-12-23T22:33:37.553Z"
---

# Geprüft am 2026-12-23
- **Codex:** `@openai/codex-sdk` (TypeScript) startet selbst `codex app-server`, je Durchlauf neu. Dokumentiert sind Starten, Fortsetzen, Streaming, Abbruch per Signal und eigene Werkzeuge (experimentell). Nicht dokumentiert: Freigaben, Nachricht in den laufenden Durchlauf, Verzweigen, Gesprächs- und Modelllisten. OpenAI empfiehlt für eigene Oberflächen mit Freigaben `app-server`, das SDK für Automatisierung und CI.
- **Antigravity:** Das offizielle SDK (`google-antigravity`, 0.1.x) gibt es nur für Python; TypeScript und Go sind angekündigt. Dokumentierte Anmeldung: Gemini-API-Key, Google Cloud oder lokale Modelle, nichts zum Abo. FORGE nutzt nur Abos. `lukehutch/agy-ts-api` ist inoffiziell und steuert für das Abo ebenfalls `agy`.
- Folge: bei `codex app-server` und `agy acp` bleiben. Neu prüfen, wenn Google ein TypeScript-SDK mit Abo-Anmeldung bringt.
- **Abo-Regel von OpenAI** (learn.chatgpt.com/codex/app-server, „Auth endpoints“): Lokale oder Open-Source-Apps mit app-server-Anmeldung dürfen weiterlaufen, empfohlen wird „Sign in with ChatGPT“. Für kommerzielle oder gehostete Dienste war sie nie erlaubt.

# Protokoll nachschlagen
`codex app-server generate-ts --experimental --out <ordner>` schreibt die Typen der installierten Version. Was `agy acp` kann, steht in der Antwort auf `initialize`; 1.6.3 meldet nichts zu Umbenennen, Archiv, Hintergrundbefehlen oder Nachrichten in einen laufenden Durchlauf.

# Hintergrundbefehle in Codex 0.180.0 (gemessen)
- Ein Dauerläufer bleibt nach `turn/completed` offen, sendet weiter `item/commandExecution/outputDelta` und erst am Ende `item/completed`. `processId` steht nicht im `item/started`, sondern in `thread/backgroundTerminals/list`.
- `thread/backgroundTerminals/terminate` beendet ihn, das Item endet dann mit `status: "failed"`.
- Mit `Start-Process` startet Codex Befehle manchmal abgekoppelt. Die sieht niemand, auch die Liste nicht.
- Ein Ende im Hintergrund weckt Codex nicht, anders als bei Claude Code.
- Code dazu: `leftRunning`, `stopTask`, `taskOutput`, `rename` in `agents/codex-driver.ts` und `agent-session.ts`, `archive` und `rename` in `agents/conversations.ts`. Solange etwas im Hintergrund läuft, startet FORGE den Prozess für Remote nicht um.
