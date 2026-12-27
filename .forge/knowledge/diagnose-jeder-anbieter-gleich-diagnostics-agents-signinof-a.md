---
title: "Diagnose: jeder Anbieter gleich (Diagnostics.agents, signInOf, agentCapabilities, DiagnosticsPage)"
summary: "Wie die Diagnose alle Anbieter samt Claude Code mit denselben Zeilen und derselben Fähigkeitsliste zeigt, woher Konto und Abo kommen; vor Änderungen an Diagnose, Telefon-Diagnose oder neuen Anbietern lesen."
tags: ["einstellungen","ui","agenten","sidecar","telefon","konvention"]
updated: "2026-12-27T12:50:46.780Z"
---

# Diagnose: jeder Anbieter gleich

Wunsch des Besitzers (2026-12-26): Die Diagnose darf Claude Code nicht anders behandeln als Codex und Antigravity.

- `system.diagnostics` liefert `agents` für **alle** `AGENT_IDS`, Claude Code zuerst: Programm, `signIn` (loggedIn, method, plan, error), `keysStripped`, `capabilities`. Neues immer dort ergänzen, nie als Sonderfeld für Claude.
- `claude` und `auth` auf oberster Ebene bleiben nur für Anmeldedialog, Einrichtungsassistent und `/status`.
- `method`: `account` (Konto des Anbieters), `apiKey` oder das Wort des Programms. Bei Claude aus `claude auth status` (`signInOf`), bei den anderen über `signedInByKey` im Adapter (optional, meldet der Compiler nicht). E-Mail-Adressen zeigt die Diagnose bewusst nicht.
- **Abo**: Codex nennt es nur zusammen mit den Limits. Der Sidecar nimmt es aus der letzten Messung (`ProviderService.knownPlan`, startet nichts), die Seite legt `useProviderUsage` darüber, „Neu prüfen“ liest erst `providers.usage`, dann die Diagnose. agy nennt kein Abo.
- **Fähigkeiten**: `agentCapabilities(id)` in `agents/capabilities.ts` hat für alle dieselben Punkte in derselben Reihenfolge (`Way`), `test/agent-features.test.ts` prüft das.
- Telefon: `system.agent` in `i18n/*/phone.ts` baut für jeden Anbieter denselben Satz.
- Meldet sich jemand an oder ab oder schaltet einen Anbieter um, verwirft `server-events.ts` die geladene Diagnose.
- Tests: `components/settings/DiagnosticsPage.test.tsx`. (Der früher hier genannte Telefon-Test „names git, gh …“ verweist auf eine Datei, die es nicht mehr gibt; Nachfolger unbekannt.)
