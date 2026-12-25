---
title: "Tempo der Oberfläche: was ruckelt, was gilt, wie man misst (Layout-Zwang, Intl, Radix body, Markdown-Cache, Virtualizer)"
summary: "Gemessene Bremsen der Desktop-Oberfläche und die Regeln daraus; lesen, bevor man Listen, Chat, Dialoge, Seitenwechsel oder Animationen baut oder wenn etwas laggt."
tags: ["performance","ui","chat","stolperfalle","preview","konvention"]
updated: "2026-12-25T21:50:40.556Z"
---

Stand 2026-12-25. Auftrag des Besitzers: Das Programm muss sich sehr „snappy“ anfühlen, ohne Übergänge und Animationen zu verlieren. Seitenwechsel selbst: Eintrag „Bewegung und Pixel-Effekte“.

## Regeln
- **Seitenwechsel nie nur als React-Transition.** `startTransition` weicht jeder anderen Aktualisierung; eine schreibende Session hat eine pro Bild. Gemessen: alte Seite weg, neue kam bis zu 4 s nicht. `usePageMorph` baut in Häppchen und erzwingt nach `SLICES_MS`.
- **Kein Messen pro Bild** (`clientWidth`, `scrollTop`, `getComputedStyle`, `getAnimations`) in Animationen, Scroll- oder Beobachter-Rückrufen: das erzwingt ein Layout mitten im Seitenaufbau. Farben der Pixel-Bilder über `inks()` (`pixel-stage.ts`, zweimal je Sekunde), Scrollstand über `virtualizer.scrollOffset` und `scrollRect`.
- **Datum und Zahl nur über `formatDate`, `formatPercent` (`lib/utils.ts`).** `toLocaleString` mit Optionen baut jedes Mal einen neuen Formatierer.
- **Radix sperrt die Maus am `body`** (`pointer-events: none`) und setzt `--removed-body-scroll-bar-size`. Beides vererbt sich: bei jedem Öffnen und Schließen wurden 2.400 bis 2.900 Elemente neu berechnet. In `styles.css` hat `#root` deshalb einen eigenen Wert, ein `body::after` (z-index 39) fängt die Klicks ab, die Variable ist per `@property` nicht vererbt. Folge: In `#root` nichts mit z-index über 39 außer Meldungen, sonst bleibt es unter offenen Menüs klickbar.
- **Lange Tabellen** mit `useGrowingCount` (`lib/timing-hooks.ts`), Listen mit `useVirtualizer`.
- **Markdown** wird nach Text gemerkt (`Markdown.tsx`, 1,5 Mio. Zeichen) und im Leerlauf vorbereitet (`warmMarkdown`).

## Chat (`ChatPanel.tsx`)
- Der Virtualizer ist aus, bis der Verlauf da ist, und startet dann am Ende (`initialOffset`). Vorher baute er erst die obersten Zeilen und warf sie weg.
- Am Ende rückt er nicht selbst nach (`shouldAdjustScrollPositionOnItemSizeChange`), das macht der ResizeObserver einmal je Bild.
- **Doppelte Zeilen-Schlüssel lassen den Chat endlos springen** (zwei Höhen unter einem Schlüssel). Schlüssel neuer Kartenarten deshalb mit `ev.seq` bilden oder sicher sein, dass die Kennung nur einmal geschrieben wird.

## Messen
In `apps/desktop/node_modules/.cache/forge-preview` (nur lokal): `bigdata.mjs` legt `data-big` an (30 Projekte, 160 Sessions, zwei Chats mit 2.000 Events), dann `PREVIEW_DATA=data-big bash prod.sh <dist> <skript>` auf einem Produktions-Build. `median.mjs` vergleicht Versionen, `snappy.mjs` misst jede Aktion (`PROF=` und `TRACE=` mit einem Muster zeigen Funktionen und Layout), `miss.mjs` und `chatpos.mjs` prüfen, dass Seiten ankommen und der Chat seine Stelle hält. Einzelne Läufe schwanken um das Doppelte: Versionen abwechselnd und mit Median vergleichen. Nach jeder Optimierung am Chat `chatpos.mjs` laufen lassen.

## Offen
Der erste Chat nach dem Start braucht beim Aufbau einmal spürbar länger als jeder weitere.
