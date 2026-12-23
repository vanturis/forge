---
title: "KI-Anbieter im Text erkennen, auch falsch geschrieben; Name nur als Wort (provider-mentions, plain, shiftSpans)"
summary: "Wie Nachrichten Codex, Antigravity und Claude trotz Tippfehlern erkennen und wie der Nutzer einen Namen per Rechtsklick ausnimmt; vor Änderungen an provider-mentions, Composer-Markierung oder providerNote lesen."
tags: ["composer","chat","agenten","konvention","stolperfalle","telefon"]
updated: "2026-12-23T23:46:58.283Z"
---

# Erkennung (Wunsch des Besitzers, 2026-12-24: muss sehr gut erkennen)
- `packages/protocol/src/provider-mentions.ts`, dieselbe Funktion für Oberfläche und Sidecar.
- `NAMES`: Schreibweisen mit beliebigen Trennern und Diktat-Varianten („Anti-Gravity“, „Kodex“, „Chat GBT“, „Cloud Code“). `TYPED`: Tippfehler nach Abstand (Antigravity 2, sonst 1), gleicher erster Buchstabe Pflicht.
- Gegenwörter stehen in `TYPED.not`: „Code“, „Codec“, „clause“, „Antigravität“. Bei neuen Namen den Test „does not take other words for a slip“ um ähnliche echte Wörter erweitern.
- Modellnamen dürfen erst ab 6 Buchstaben einen Tippfehler haben, sonst würde „Codex Astro“ zu einem Modell.
- `providersHinted()` muss alles finden, was `findProviderMentions()` findet: Ohne Treffer dort werden die Modelle nie geladen.

# Name nur als Wort (`plain`)
- Rechtsklick auf das farbige Wort im Eingabefeld oder das X am Anbieter-Chip. Ausgenommene Wörter sind gepunktet unterstrichen, Rechtsklick macht es rückgängig. Es gilt für diese Stelle, nicht für das Wort allgemein.
- Das Textfeld verdeckt die farbige Kopie: Getroffen wird über die Rechtecke der Spans `[data-name-at]` in der Kopie (`nameMenu`).
- `plain` sind Positionen im Text. Sie liegen im Entwurf (`stores/drafts.ts`), wandern bei jeder Änderung mit (`shiftSpans`), gehen mit `sessions.start`/`sessions.send` und stehen in `user.message`. Beim Bearbeiten einer gesendeten Nachricht rechnet der Sidecar sie um, mit `byWord`, weil dort mehrere Stellen zugleich geändert sind.
- Claude bekommt dazu einen Hinweis (`onlyWords`), sonst könnte es wegen des Namens im Text trotzdem Arbeit abgeben.
- Telefon: `provider_is_word` bei `send_message` und `start_session`. Befehlspalette: `draft-only-words`.
