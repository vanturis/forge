---
title: "Remote-Steuerung von Codex und Antigravity (CodexHub, AgyRemote, RemoteGuard, ChatGPT-App, agy --remote-control)"
summary: "Wie Codex- und Antigravity-Sessions am Handy erscheinen, warum Codex dafür einen gemeinsamen Prozess und Antigravity einen Wechsel braucht, wie die Sperrliste per Hook greift und wie man es ohne Handy testet."
tags: ["sessions","agenten","telefon","sidecar","codex","stolperfalle"]
updated: "2026-12-23T20:20:42.170Z"
---

Umgesetzt am 2026-12-23 auf Wunsch des Besitzers. Schalter ist die vorhandene Remote-Steuerung (global), `RemoteBridge` verbindet jede laufende Session, `AgentSession.setRemoteControl` meldet den Stand als `bridge_state` wie Claude Code.

# Codex (`agents/codex-hub.ts`)
- `remoteControl/enable { ephemeral: true }` am `codex app-server`. ChatGPT sieht den ganzen Computer als einen Ort: Alle Sessions ziehen deshalb in einen gemeinsamen Prozess, der `CodexDriver` spricht dann über einen Port des Hubs.
- Nach dem Ausschalten bleiben sie dort, bis die letzte zu ist: Ein Gespräch hat einen „active writer“, ein anderer Prozess bekäme es nicht.
- FORGE sieht Nachrichten vom Handy als `userMessage` ohne eigene `clientId`. Freigaben gehen an beide Seiten, `serverRequest/resolved` schließt die Karte. Verstellt das Handy Rechte (`thread/settings/updated`), setzt FORGE sie zurück.
- **ChatGPT verlangt Zwei-Faktor-Anmeldung** (HTTP 403 „Multi-factor authentication required“). Der Grund steht nur im Log, deshalb `RUST_LOG`. Koppeln über `remote.pair` (`remoteControl/pairing/start { manualCode: true }`).
- OpenAI nennt es experimentell und dokumentiert nur den Weg über die Desktop-App.

# Antigravity (`agents/agy-remote.ts`)
- `agy acp` hat keinen Schalter. Im Leerlauf wird die Session geparkt: ACP-Prozess beendet, `agy --remote-control --conversation <id>` mit `stdin: ignore` gestartet (mit offener Pipe hängt es ohne Ausgabe). Die nächste Nachricht aus FORGE beendet das und setzt über ACP fort.
- `--add-dir <Datenordner>/remote/antigravity/<id>`: `.agents/hooks.json`, `mcp_config.json` und `rules/` werden daraus gelesen, ohne etwas im Projekt oder in der Nutzer-Konfiguration zu ändern.
- Verbunden ist es, wenn im Log „Connection status: Connected“ steht. Antworten kommen aus `CONVERSATIONS.antigravity.history` nach dem Stop-Hook.
- **Bewusst nicht benutzt:** die lokale RPC-Schnittstelle des Programms mit dem Token aus `~/.gemini/antigravity-cli/daemon/*.json`. Undokumentiert, und FORGE liest keine Zugangsdaten.

# Sperrliste (`agents/remote-guard.ts`)
- Hook vor jedem Aufruf in beiden Programmen, gemessen: greift bei Codex auch mit `approvalPolicy: never`. Schlägt ein Hook fehl, lassen beide den Aufruf durch, deshalb lehnt das Skript im Zweifel selbst ab.
- Codex führt Hooks unter Windows in PowerShell aus: Der Befehl braucht `& "…"`. Antigravity nimmt ihn ohne.
- Codex vertraut einem Hook aus `-c hooks.PreToolUse` erst mit `-c hooks.state={"<key>"={trusted_hash="…"}}`; den Hash liefert `hooks/list`. So bleibt `config.toml` unberührt.
- `guard.json` (Adresse, Token) liegt je Datenordner: Zwei Sidecars auf demselben Ordner überschreiben sich.

# Testen
- `test/remote-agents.test.ts` ohne Konto.
- Echt ohne Handy: bei Codex auf derselben Verbindung ein `turn/start` senden, das der Treiber nicht kennt. Bei Antigravity eine zweite `agy acp`-Verbindung mit `--add-dir` auf den Ordner der geparkten Session. Beides so am 2026-12-23 bestanden.
- Noch nicht geprüft: ein echtes Handy (Codex wartet auf die Zwei-Faktor-Anmeldung des Besitzers).
- Beim Aufräumen nie `taskkill /IM agy.exe`: Das beendet auch fremde Sessions.
