---
title: "Neuen KI-Anbieter anbinden: Checkliste (PROVIDER_IDS, AGENT_FEATURES, Adapter, Treiber, tokenMeters, Telefon, Statistik)"
summary: "Alle Stellen, die ein weiterer Anbieter oder ein weiteres Modell-Programm neben Claude Code, Codex und Antigravity braucht, in Reihenfolge, mit dem, was der Compiler nicht meldet. Vor dem Anbinden lesen."
tags: ["agenten","sessions","konvention","tokens","sidecar","ui","telefon","stats"]
updated: "2026-12-24T14:51:15.155Z"
---

# Neuen Anbieter anbinden (Checkliste, Stand 2026-12-24)
Wunsch des Besitzers: Weitere Anbieter sollen sich anbinden lassen und dann **alles** können, was Claude Code in FORGE kann, mit überall gleichem Ablauf. Wie Codex und Antigravity gebaut sind: `andere-anbieter-antigravity-agy-und-codex-headless-rechte-bi`. Remote-Steuerung: `fernsteuerung-von-codex-und-antigravity-remotecontrol-enable`. Protokoll nachschlagen: `sdk-fuer-codex-und-antigravity-warum-app-server-und-acp-code`.

Ein neues **Modell** eines vorhandenen Anbieters braucht nichts: Die Listen kommen vom Programm.

## 0. Vorher klären
- Gibt es ein offizielles Programm mit Anmeldung über das Abo? Kein API-Key, FORGE liest keine Anmeldedaten. Bedingungen des Anbieters prüfen (fremdes Harness erlaubt?).
- Am echten Programm messen: Sitzungsprotokoll (ACP oder eigenes), fragt es vor jeder Änderung und jedem Befehl, Hook vor jedem Aufruf, Fortsetzen, Abbrechen (auch direkt nach dem Senden), Nachricht in den Durchlauf, Verhalten ohne Anmeldung, Windows-Sandbox, wann es Tokens meldet. Nicht im System-Temp messen.

## 1. Id eintragen, dann dem Compiler folgen
`PROVIDER_IDS` in `packages/protocol/src/providers.ts`. Alles Wichtige ist `Record<ProviderId, …>` oder `Record<AgentId, …>`, `pnpm typecheck` meldet es:
- Protokoll: `PROVIDER_NAMES`, `PROVIDER_VENDORS`, **`AGENT_FEATURES`** (jede Fähigkeit muss beantwortet werden), `ProvidersSettings`, `NAMES` in `provider-mentions.ts` (Erkennung im Chat folgt daraus).
- Sidecar: `ADAPTERS`, `DRIVERS`, `CONVERSATIONS`, `PROGRAM_HOOKS` (`agents/program-hooks.ts`), `WAYS` (`agents/capabilities.ts`), `providerConfigs`, API-Key-Variablen (`providers/provider-service.ts`), Standardwerte in `persistence/db.ts`, `PROBES` in `scripts/providers-check.ts`.
- Oberfläche: `PROVIDER_TONE`, `LOGOS`, `AGENT_KEYWORDS`, Hook-Beispiel in `HooksTab.tsx`.
- Von selbst dabei: Update beim Start mit Zeile im Startbildschirm (`updateTarget`, `latest` im Adapter ist optional), `test/agent-features.test.ts`, `pnpm providers:contract`.

## 2. Was der Compiler NICHT meldet
- `TYPED` in `provider-mentions.ts`: Tippfehler im Namen.
- Skript in `agents/remote-guard.ts`: Antwortformat des Hooks je Programm (`kind === "antigravity"`, sonst das von Claude Code und Codex) und die Aufrufzeile in `command()`.
- `AgentRuntime.remoteFor`, `RemoteControl.tsx` (Texte zu Antigravity), `McpServerDialog.tsx` (`noneCodex`), Zahl der Skelette in `ProviderUsage.tsx`. Suche: `grep -rnE '"(codex|antigravity)"' packages/*/src apps/desktop/src`.
- Farbe `--color-<id>` in `styles.css`, Logo als SVG in `assets/providers` (Lizenz und Markenhinweis beachten).
- `MAX_BYTES` der Regeldatei in `MemoryEditor.tsx`, Suchwörter in `settings-index.ts` und `palette-actions.tsx`, Projekterkennung in `projects/tech.ts`.
- Backup und Sync der Konfiguration: `providerRoots` in `config/config-files.ts`. Keine Dateien mit Geheimnissen oder rechnergebundenen Werten aufnehmen.

## 3. Tokens pro Sekunde, Verbrauch, Prognose
- `tokenMeters[agent]` (`claude/token-meter.ts`) hat je Anbieter einen Messer, Ereignis `tokens.rate`, Anzeige `TokenRateChip`, am Telefon unter `usage`.
- `AgentSession` füttert ihn selbst. Der Treiber meldet: `host.textDelta`, `host.thinking(id, delta)`, `host.tool`, `host.toolEnd`, `host.output(tokens)`, sobald das Programm eine Antwort abrechnet, am Ende `TurnEnd.usage`.
- Text wird mit 4 Zeichen je Token geschätzt, die echte Zahl korrigiert; späte Meldungen werden verteilt (`share`). Zeit in Werkzeugen zählt nicht (`resume`).
- Gemessen: Codex meldet nach jeder Antwort (rund 60/s) und wiederholt Meldungen, deshalb `newOutput()`. agy meldet erst am Ende und zeigt Denken nicht.
- Aufträge (`provider-runs.ts`) zählen über `ProviderEvent` mit, `end.usage` nicht vergessen.
- Plan und Limits: `ProviderAdapter.account()`. Prognose kommt von selbst, wenn es je Fenster `minutes` und ein festes `resetsAt` liefert; sie braucht 3 Messwerte über mindestens 1/30 der Fensterlänge.

## 4. Modell und Aufwand
- Für alle Projekte in der Karte des Anbieters (`settings.providers`, nur lokal), je Projekt in `Project.providerModels`. Beides führt `providerDefaults()` zusammen.
- Hat das Projekt ein eigenes Modell ohne eigenen Aufwand, gilt der Standard dieses Modells und nicht der globale Aufwand.

## 5. Statistik und Website (eigene Bereitstellung)
- `<id>Turns` in `UsageTotals` und in der Abfrage in `persistence/db.ts`, dazu im Bericht der App.
- `services/stats`: `lib/report.ts`, `components/charts.tsx` (Aufteilung und Kosten je Durchlauf ziehen die anderen von `claudeTurns` ab), `lib/models.ts`, `landing/visuals.tsx`, `lib/messages.ts`. Der Dienst muss vor der App online sein.

## 6. Telefon, Texte, Doku
- Telefon: `phone/tools.ts`, `phone-service.ts`, Beschreibungen in `i18n/*/phone-tools.ts`. `test/phone-coverage.test.ts` prüft nur, ob Methoden erreichbar sind, nicht die Anbieter.
- Alle Texte deutsch und englisch. Texte im Chat laufen durch `say()`/`agentText()`.
- README in beiden Sprachen, Banner, Social Preview, GitHub-Beschreibung, `docs/SECURITY*`, `docs/ARCHITECTURE*`, ADR 0016.

## 7. Prüfen
- `fake-agent.mjs` und `fake-cli.mjs` um das neue Protokoll erweitern, dann `agents`, `agent-features`, `providers`, `provider-config`, `remote-agents`, `small-tasks`, `token-meter`, `phone-coverage`.
- `pnpm providers:check <id> --accept` legt den ersten Stand an, `FORGE_E2E_PROVIDERS=<id> pnpm providers:contract` prüft mit dem echten Programm Freigabe, Ablehnung, Sperrliste beim Lesen, Nachricht in den Durchlauf, Stoppen und Übergabe.
- Von Hand: Planmodus, Fragen, Fortsetzen nach Neustart, Zurückspulen, `/`-Befehle, MCP, Bilder, Limit erreicht, Remote, Nutzungskarte, Prognose, Umbenennen und Archivieren, Windows und macOS.
