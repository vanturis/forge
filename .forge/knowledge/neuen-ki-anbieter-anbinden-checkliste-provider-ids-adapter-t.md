---
title: "Neuen KI-Anbieter anbinden: Checkliste (PROVIDER_IDS, Adapter, Treiber, tokenMeters, Telefon, Statistik, Website)"
summary: "Alle Stellen, die ein weiterer Anbieter oder ein weiteres Modell-Programm neben Claude Code, Codex und Antigravity braucht, in Reihenfolge, mit dem, was der Compiler nicht meldet. Vor dem Anbinden lesen."
tags: ["agenten","sessions","konvention","tokens","sidecar","ui","telefon","stats"]
updated: "2026-12-23T22:39:32.116Z"
---

# Neuen Anbieter anbinden (Checkliste, Stand 2026-12-23)
Wunsch des Besitzers: Weitere Modelle sollen sich später anbinden lassen und dann **alles** können, was Claude Code in FORGE kann. Wie Codex und Antigravity gebaut sind und was gemessen wurde: `andere-anbieter-antigravity-agy-und-codex-headless-rechte-bi`. Remote-Steuerung: `fernsteuerung-von-codex-und-antigravity-remotecontrol-enable`. Protokoll nachschlagen, Hintergrundbefehle: `sdk-fuer-codex-und-antigravity-warum-app-server-und-acp-code`.

Ein neues **Modell** eines vorhandenen Anbieters braucht nichts: Die Listen kommen vom Programm (`modelArgs`, `parseModels`).

## 0. Vorher klären
- Gibt es ein offizielles Programm mit Anmeldung über das Abo? Kein API-Key, FORGE liest keine Anmeldedaten. Bedingungen des Anbieters prüfen (fremdes Harness erlaubt?).
- Am echten Programm messen: Sitzungsprotokoll (ACP oder eigenes), fragt es **vor jeder** Änderung und jedem Befehl (daran hängt die Sperrliste), Fortsetzen, Abbrechen, Verhalten ohne Anmeldung, Windows-Sandbox, wann es Tokens meldet.

## 1. Id eintragen, dann dem Compiler folgen
`PROVIDER_IDS` in `packages/protocol/src/providers.ts`. Die meisten Tabellen sind `Record<ProviderId, …>` oder `Record<AgentId, …>`, `pnpm typecheck` meldet sie:
- Protokoll: `PROVIDER_NAMES`, `PROVIDER_VENDORS`, `REMOTE_APPS`, `ProvidersSettings`, `NAMES` in `provider-mentions.ts`.
- Sidecar: `ADAPTERS` (`providers/index.ts`), `DRIVERS` (`agents/index.ts`), `CONVERSATIONS` (`agents/conversations.ts`), `providerConfigs` (`config/providers/index.ts`), API-Key-Variablen, die entfernt werden (`providers/provider-service.ts`), Standardwerte in `persistence/db.ts`.
- Oberfläche: `PROVIDER_TONE`, `LOGOS` (`components/providers`), `AGENT_KEYWORDS` (`extensions/sections.ts`), Hook-Beispiel in `HooksTab.tsx`.

## 2. Was der Compiler NICHT meldet
- `providersHinted()` in `provider-mentions.ts`: feste Ausdrücke, ohne Eintrag erkennt der Chat den Namen nie. Dazu `workspace/provider-mentions.tsx` (`const [antigravity, codex] = queries`, feste Reihenfolge).
- Fähigkeiten: `takesMessagesWhileWorking`, `hasFastMode`, `SUBAGENT_EFFORT_PROVIDERS`. Die ersten beiden schließen nur Antigravity aus, ein neuer Anbieter gilt also ungeprüft als fähig.
- Optionale Methoden des Treibers und von `CONVERSATIONS`: `stopTask`, `taskOutput`, `rename`, `archive`, `callIdOf`, `leftovers`. Fehlen sie, fällt die Funktion still weg.
- Zweiteilungen „Codex, sonst Antigravity“: `agents/capabilities.ts` (`via(...)`), `AgentRuntime.remoteFor`, `RemoteControl.tsx`, `McpTab.tsx`, `McpServerDialog.tsx`, `SkillMarketplace.tsx`, `ProviderUsage.tsx`. Suche: `grep -rnE '"(codex|antigravity)"' packages/*/src apps/desktop/src`.
- Farbe `--color-<id>` in `styles.css`, Logo als SVG in `assets/providers` (Lizenz und Markenhinweis beachten).
- `MAX_BYTES` der Regeldatei in `MemoryEditor.tsx`, Suchwörter in `settings-index.ts` und `palette-actions.tsx`, Projekterkennung in `projects/tech.ts`.
- Backup und Sync der Konfiguration: `providerRoots` in `config/config-files.ts`. Keine Dateien mit Geheimnissen oder rechnergebundenen Werten aufnehmen.

## 3. Tokens pro Sekunde, Verbrauch, Prognose
- `tokenMeters[agent]` (`claude/token-meter.ts`) hat je Anbieter einen Messer, Ereignis `tokens.rate { agent, perSecond }`, Anzeige `TokenRateChip` auf der Nutzungskarte des jeweiligen Anbieters, am Telefon unter `usage`.
- `AgentSession` füttert ihn selbst. Der Treiber muss dafür nur melden: `host.textDelta`, `host.thinking(id, delta)`, `host.tool`, `host.toolEnd`, und `host.output(tokens)`, sobald das Programm eine Antwort abrechnet. Am Ende des Durchlaufs `TurnEnd.usage`.
- Text wird mit 4 Zeichen je Token geschätzt, die echte Zahl korrigiert. Späte Meldungen werden über die Schreibzeit verteilt (`share`), sonst gäbe es Ausschläge von Tausenden Tokens pro Sekunde. Zeit in Werkzeugen zählt nicht (`resume`).
- Gemessen: Codex meldet nach jeder Antwort und kommt auf den echten Wert (rund 60/s). Codex wiederholt Meldungen, deshalb `newOutput()`. agy 1.6.3 meldet erst am Ende und zeigt Denken nicht: während des Laufs steht nur der sichtbare Text da (rund 40/s), am Ende kurz der Durchschnitt mit Denken (rund 300/s).
- Aufträge (`provider-runs.ts`) zählen über `ProviderEvent` mit, `end.usage` nicht vergessen.
- Plan und Limits: `ProviderAdapter.account()`. Ohne Fenster zeigt die Karte unten links auch keine Tokens pro Sekunde.
- Prognose: kommt von selbst, wenn `account()` je Fenster `minutes` und ein festes `resetsAt` liefert. `ProviderService` speichert Messwerte in `usage_samples` (Schlüssel `<id> <scope>:<minuten>`, neben denen von Claude) und liest nach jedem Durchlauf neu, höchstens alle 5 Minuten (`noteWork`). Sie braucht 3 Messwerte über mindestens 1/30 der Fensterlänge (Woche: 2 Stunden).

## 4. Modell und Aufwand
- Für alle Projekte in der Karte des Anbieters (`settings.providers`, nur lokal), je Projekt in `Project.providerModels` (Projekteinstellungen, Telefon `project`, Werkzeug `manage_projects` mit `provider`, Sync). Beides führt `providerDefaults()` zusammen, für Oberfläche und Sidecar dieselbe Funktion. Neue Anbieter erscheinen dort ohne Zutun.
- Hat das Projekt ein eigenes Modell ohne eigenen Aufwand, gilt der Standard dieses Modells und nicht der globale Aufwand: Die Stufen unterscheiden sich je Modell.

## 5. Statistik und Website (eigene Bereitstellung)
- `<id>Turns` in `UsageTotals` und in der Abfrage in `persistence/db.ts`, dazu im Bericht der App.
- `services/stats`: `lib/report.ts` (Feld und Obergrenze), `components/charts.tsx` (Aufteilung und Kosten je Durchlauf ziehen die anderen von `claudeTurns` ab), `lib/models.ts` (Modellnamen), `landing/visuals.tsx`, `lib/messages.ts`. Der Dienst muss vor der App online sein.

## 6. Telefon, Texte, Doku
- Telefon: `phone/tools.ts`, `phone-service.ts` (Remote, Plugins), Beschreibungen in `i18n/*/phone-tools.ts`. `test/phone-coverage.test.ts` prüft nur, ob Methoden erreichbar sind, nicht die Anbieter.
- Alle Texte deutsch und englisch (Sidecar und Desktop). Texte im Chat laufen durch `say()`/`agentText()`.
- README in beiden Sprachen, Banner, Social Preview, GitHub-Beschreibung, `docs/SECURITY*`, `docs/ARCHITECTURE*`, ADR 0016.

## 7. Prüfen
- `test/fixtures/agents/fake-agent.mjs` und `fake-cli.mjs` um das neue Protokoll erweitern, dann `agents`, `providers`, `provider-config`, `remote-agents`, `small-tasks`, `token-meter`, `phone-coverage`.
- Von Hand mit echtem Konto: Freigabe und Ablehnung einer Änderung, Sperrliste, Planmodus, Fragen, Stoppen, Fortsetzen nach Neustart, Zurückspulen, `/`-Befehle, MCP von FORGE, Bilder, Limit erreicht, Remote, Nutzungskarte, Tokens pro Sekunde, Prognose, Hintergrundbefehle, Umbenennen und Archivieren, Diagnose, Windows und macOS.
