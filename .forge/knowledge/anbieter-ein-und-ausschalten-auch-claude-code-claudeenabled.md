---
title: "Anbieter ein- und ausschalten, auch Claude Code (claudeEnabled, enabledAgents, leadAgent, Einrichtungsassistent)"
summary: "Wer in FORGE eingeschaltet ist und führt, warum eine Anmeldung einschaltet, warum einer immer an bleibt und wie der Assistent die Anbieter anbietet. Vor Änderungen an Anbieter-Schaltern, Assistent oder Standardanbieter lesen."
tags: ["agenten","einstellungen","sidecar","ui","konvention"]
updated: "2026-12-24T18:52:19.590Z"
---

# Anbieter ein- und ausschalten (seit 2026-12-24)

Wunsch des Besitzers: „Es soll ja nicht nur Claude Code sein, sondern alles.“ Claude Code hat denselben Schalter wie Codex und Antigravity.

- Immer `enabledAgents(settings)` und `leadAgent(settings)` aus `packages/protocol/src/providers.ts` fragen, nie `["claude", ...]` selbst zusammensetzen. Fehlt `claudeEnabled` (alte Einstellungen), gilt es als an. Die Liste ist nie leer.
- `claudeEnabled` ist eine eigene Einstellung, die anderen stehen in `settings.providers`. Beide gelten nur für diesen Rechner (`LOCAL_SETTINGS` im Sync).
- **Anmelden schaltet ein:** `ProviderService.login` und der Rückruf von `ClaudeSetupService` in `app.ts`. Ist Claude Code nicht bereit, führt der neue Anbieter ab dann neue Sessions (`leadWithoutClaude`).
- **Einer bleibt an:** `keepOne` in `rpc/handlers.ts` lehnt das Ausschalten des letzten ab, auch für Telefon und Palette.
- **Assistent:** `ProviderCards setup` zeigt den Schalter erst nach der Anmeldung. Wer auf dem Rechner schon angemeldet ist, wird beim ersten Start einmal eingeschaltet. Wer ohne Claude Code weitergeht, bekommt `claudeEnabled: false`; eine spätere Anmeldung schaltet es wieder ein.
- Ausgeschaltet führt Claude Code nichts, bekommt keine Aufträge, schreibt keine kurzen Texte und der Anmelde-Dialog bleibt weg. Bestehende Sessions von Claude lassen sich dann nicht fortsetzen, wie bei den anderen.
