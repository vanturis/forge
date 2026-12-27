---
title: "Standardwerte neuer Installationen (DEFAULT_SETTINGS, Migration, Vorgabe des Besitzers)"
summary: "Welche Einstellungen neue Installationen bekommen, warum bestehende sie nicht bekommen und welche Stellen man bei einem geänderten Standard nachziehen muss."
tags: ["einstellungen","sidecar","konvention","tests","stolperfalle"]
updated: "2026-12-27T12:45:48.659Z"
---

Vorgabe des Besitzers (2026-12-27): Seine eigenen Einstellungen sind der Standard. `DEFAULT_SETTINGS` in `packages/sidecar/src/persistence/db.ts`:

- `defaultModel` opus, `defaultEffort` und `subagentEffort` high (alle drei nur Claude Code), `fullContextWindow` an, `longSessionTokens` 800.000, `limitWarnings` aus.
- `focusChat` aus und `transparency` medium: ausdrücklich so gewünscht.
- Projektwissen je Projekt an, alle Regeln der Sperrliste an.
- Bewusst nicht übernommen: Sprache, Update-Kanal, Ordner, Anbieter, Sync (persönlich).

## Regeln beim Ändern eines Standards
- `getSettings` füllt fehlende Schlüssel aus `DEFAULT_SETTINGS`. Ein neuer Standard ändert also auch bestehende Installationen, die nie gewählt haben. Deshalb schreibt eine Migration den alten Wert fest, wo `setupDone` wahr ist (Muster: `transparency`, `fullContextWindow`).
- Nachziehen: Docs der Website (`services/stats/src/content/docs/pages`: `settings.ts` mit den Spalten Standard/Default, dazu `usage.ts`, `models.ts`, `sessions.ts`), `db-settings.test.ts`.
- Tests, die den Limit-Hinweis prüfen, müssen `limitWarnings` selbst einschalten.
