---
title: "Standardwerte neuer Installationen (DEFAULT_SETTINGS, Migration, Vorgabe des Besitzers)"
summary: "Welche Einstellungen neue Installationen bekommen, warum bestehende sie nicht bekommen und welche Stellen man bei einem geänderten Standard nachziehen muss."
tags: ["einstellungen","sidecar","konvention","tests","stolperfalle"]
updated: "2026-12-27T09:31:30.933Z"
---

Vorgabe des Besitzers (2026-12-27): Seine eigenen Einstellungen sind der Standard. `DEFAULT_SETTINGS` in `packages/sidecar/src/persistence/db.ts`:

- `defaultModel` opus, `defaultEffort` und `subagentEffort` high (alle drei nur Claude Code), `fullContextWindow` an, `longSessionTokens` 800.000, `limitWarnings` aus.
- `focusChat` aus und `transparency` medium: ausdrücklich so gewünscht.
- Bewusst nicht übernommen: Sprache, Update-Kanal, Ordner, Anbieter, Sync, Telefon (persönlich). Seine Sperrliste ist lockerer als der Standard; sie ist Sicherheit für alle Nutzer und wurde nur mit Rückfrage behandelt, nicht still übernommen.

## Regeln beim Ändern eines Standards
- `getSettings` füllt fehlende Schlüssel aus `DEFAULT_SETTINGS`. Ein neuer Standard ändert also auch bestehende Installationen, die nie gewählt haben. Deshalb schreibt eine Migration den alten Wert fest, wo `setupDone` wahr ist (Muster: `transparency`, `fullContextWindow`).
- Nachziehen: Docs der Website (`services/stats/src/content/docs/pages`: `settings.ts` mit den Spalten Standard/Default, dazu `usage.ts`, `models.ts`, `sessions.ts`), Texte des Telefons (`phone-tools.ts`), `db-settings.test.ts`.
- Tests, die den Limit-Hinweis prüfen, müssen `limitWarnings` selbst einschalten.
- Ganze Sidecar-Suite nur mit `pnpm test`. `pnpm exec vitest run` ohne Ausschluss startet auch `test/e2e` mit der echten Claude CLI und kostet Kontingent.
