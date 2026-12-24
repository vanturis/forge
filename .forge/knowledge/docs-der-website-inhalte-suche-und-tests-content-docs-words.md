---
title: "Docs der Website: Inhalte, Suche und Tests (content/docs, words.ts, search.test.ts, /docs)"
summary: "Wie die Dokumentation unter forge.vanturis.de/docs aufgebaut ist, wie man eine Funktion dort ergänzt und wie die Suche Fragen, Synonyme und Tippfehler auflöst. Bei jeder neuen oder geänderten Funktion von FORGE lesen."
tags: ["stats","suche","i18n","konvention","stolperfalle"]
updated: "2026-12-24T18:51:58.240Z"
---

# Docs der Website (services/stats, seit 2026-12-24)

Wunsch des Besitzers: alle Funktionen genau beschrieben, auch die Einrichtung, und eine Suche, die aus beliebigen Eingaben erkennt, was gemeint ist.

## Inhalte
- Eine Datei je Seite in `src/content/docs/pages/<slug>.ts`, Deutsch und Englisch nebeneinander. Format und Auszeichnung (`**fett**`, `[[Strg+K]]`, `[Text](slug#abschnitt)`) stehen in `content/docs/types.ts`. Menü und Reihenfolge: `content/docs/index.ts` (`interface` ist reserviert, daher `interfacePage`).
- **Neue oder geänderte Funktion in FORGE: den Abschnitt in den Docs mitändern** und in `src/lib/docs/search.test.ts` eintragen, was man dafür tippen würde. Beschriftungen genau wie in `apps/desktop/src/i18n`.
- `content/docs/docs.test.ts` prüft: gleiche Blöcke in beiden Sprachen, alle Verweise, keine Gedankenstriche, keine offene Auszeichnung.
- Screenshots: `node scripts/shots.mjs` erzeugt sie aus denen der README.

## Suche
- Läuft im Browser über einen Index je Sprache (`/api/docs/<sprache>`, etwa 200 KB, erst beim Öffnen geladen). `lib/docs/search.ts`: Wortstamm, halbe Wörter, Zusammensetzungen, Tippfehler, Umlaute als ae/oe/ue; rechts steht gleich die Antwort.
- `lib/docs/words.ts`: Wörter mit gleicher Bedeutung, Füllwörter, Wendungen. Zu weite Gruppen verwässern alles: „plan“ bei den Limits fand den Plan-Modus.
- `keywords` je Abschnitt sind unsichtbar und tragen viel: Umgangssprache, Fragen, Fehlermeldungen, die andere Sprache.

## Stolperfallen
- Der Browser darf `lib/docs/entries.ts` nicht importieren (enthält alle Texte beider Sprachen), nur `entries-client.ts`.
- Der Kopf der Docs (`components/docs/head.tsx`) liegt im Layout, damit das Bild beim Blättern weiterläuft; Titel und Text kommen dort aus `usePathname`.
- Neue Seiten unter `/docs` brauchen nichts in `proxy.ts`, das Muster deckt sie ab.
