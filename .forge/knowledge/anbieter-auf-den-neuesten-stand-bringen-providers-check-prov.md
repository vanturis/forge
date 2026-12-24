---
title: "Anbieter auf den neuesten Stand bringen (providers:check, providers:contract, AGENT_FEATURES, provider-surface)"
summary: "Ablauf, wenn der Besitzer sagt „pass FORGE an die neuesten Funktionen der Anbieter an“: was neu ist finden, einbauen, mit den echten Programmen prüfen; dazu Kontingent-Falle und Temp-Ordner-Falle."
tags: ["agenten","update","sdk","tests","konvention","stolperfalle"]
updated: "2026-12-24T14:50:25.655Z"
---

# Anbieter auf den neuesten Stand bringen

Wunsch des Besitzers (2026-12-24): Sagt er, FORGE soll an die neuesten Funktionen der Anbieter angepasst werden, muss das zuverlässig klappen, für jeden Anbieter gleich.

## Ablauf
1. `pnpm providers:check` (alle) oder `pnpm providers:check codex --full`. Kostet kein Kontingent. Vergleicht das installierte Programm mit `packages/sidecar/provider-surface/<id>.json`: neue und verschwundene Befehle, Optionen, Protokollmethoden; „FORGE USES, BUT THE PROGRAM NO LONGER HAS“; „Switched off in AGENT_FEATURES“; Changelog seit der letzten Durchsicht.
2. Jede Zeile bewerten. Beispiele vom 2026-12-24: Codex „default to automatic approval review“ führte zu `approvalsReviewer: "user"`, bei agy verriet „steered session/prompt turns“, dass Nachrichten in den Durchlauf gehen.
3. Einbauen, `AGENT_FEATURES` (`packages/protocol/src/providers.ts`) umstellen. `test/agent-features.test.ts` schlägt fehl, wenn Tabelle und Treiber nicht zusammenpassen. Telefon, Suche, Texte de/en.
4. `pnpm providers:contract` mit den echten Programmen, einzeln mit `FORGE_E2E_PROVIDERS=codex`. Dauert etwa 30 s je Anbieter.
5. `pnpm providers:check --accept`, Projektwissen und ADR 0016 aktualisieren.

Für Claude Code gilt zusätzlich der Eintrag `claude-code-und-agent-sdk-aktuell-halten-neuerungen-pruefen`.

## Stolperfallen
- **Kontingent:** Antigravity hat nur ein Wochenfenster. Am 2026-12-24 haben Messungen es aufgebraucht (Reset 2026-12-30). Vor jedem echten Lauf `agy usage --json` und bei Codex `account/rateLimits/read` ansehen, beides ohne Verbrauch, und den Nutzer fragen.
- **Nie im System-Temp testen:** Dort schreibt agy immer ohne Rückfrage, und es sieht aus, als frage es gar nicht mehr. Der Vertragstest nutzt deshalb `~/.forge-contract-<pid>`.
- Testgespräche danach löschen: `agy conversations clean --yes <id>`, bei Codex `thread/delete`.
- Verzweige nie nach dem Namen eines Anbieters, immer über `AGENT_FEATURES` oder `Record<AgentId, …>`.

## Offen (Stand 2026-12-24)
- Antigravity im Vertragstest: Freigabe von Dateiänderungen außerhalb von Temp und Übergabe einer Session (Kontingent war leer).
- Remote-Steuerung am echten Handy, beide Anbieter.
- Google dokumentiert für Hooks `force_ask` („always prompts, ignoring cached permissions“). Damit gälten FORGEs Freigaben auch gegen gespeicherte Regeln in agy. Nicht eingebaut, weil nicht messbar.

## Entscheidung zum Namen
Antigravity bleibt „Antigravity“: So heißen Programm, App und Konto-Seite bei Google. „Gemini“ ist die Modellfamilie und der Name eines anderen Google-Programms. Im Chat und in der Suche führt „Gemini“ trotzdem zu Antigravity (`provider-mentions.ts`, `AGENT_KEYWORDS`).
