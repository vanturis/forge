---
title: "Website-Design seit 2026-12-23: lebende Pixel-Schmiede (smithy-scene.ts), Mona Sans, Live Stats, FAQ, Footer"
summary: "Gestaltung von forge.vanturis.de nach dem Umbau vom 2026-12-23: Regeln, Aufbau, was der Besitzer verlangt und abgelehnt hat, Stolperfallen, Prüfen mit Bildfolgen. Vor jeder Änderung an Startseite, Live Stats, Footer oder CSS der Website lesen."
tags: ["stats","ui","konvention","stolperfalle","preview"]
updated: "2026-12-23T12:35:38.954Z"
---

# Design der Website (services/stats)

Geht bei Widerspruch dem Eintrag `statistik-dienst-services-stats-forge-stats-vanturis-de-cool` vor (dort: Technik, Deploy, Daten).

## Auftrag des Besitzers (2026-12-23)
„Du bist Grafikdesigner“, clean, starke Animationen, wenig Text, **eigene Idee, die zu FORGE passt**. Am Einstieg nacheinander abgelehnt: statische Screenshots in Karten; großes App-Fenster; 3D-Logo mit Hammerschlag; Glutverlauf in Rippen und riesige Einzelwörter mit Balken („brutal AI-made“). Die Pixel-Schmiede: „sieht schon cool aus“.

**Lehre:** Er lehnt ab, was austauschbar wirkt. Erst fragen, was es nur bei FORGE gibt (Schmiede, Agenten, Commits, Pixel-Art aus seinem Banner), dann zeichnen.

## Regeln
- **Die Schmiede ist reines Bewegtbild**: keine Sprechblasen, Schilder oder Knöpfe darüber. Auch die vier Boxen laufen von selbst, ohne Knöpfe. Ausnahme mit seinem Einverständnis: die Farbschemata.
- **Abschnitte klar trennen**: jeder zweite Abschnitt trägt `.band` (hellerer Grund über die ganze Fensterbreite, gerasterte Pixelkante oben und unten). Ohne Band ging ihm „alles ineinander über“.
- **Sprachwahl im Header** als „EN | DE“, ohne Flaggen; unter 900 px im Menü.
- **Nichts darf beim Umschalten springen oder umbrechen**: Farbnamen stehen in festen Spalten, die Auswahl ändert nur die Farbe.
- Boxen niedrig halten, kein leerer Raum um kleine Schaubilder.
- **Wenig Text**: ein Satz je Abschnitt, FAQ mit sechs Fragen.
- **Schrift:** Mona Sans mit Breitenachse, Titel breit. **Kein `tabular-nums`**: Mona Sans zeigt damit Schreibmaschinen-Ziffern.
- Linksbündig, große Titel, keine Eyebrows. Orange als Fläche nur bei Telefon-Karte und Schlussblock.
- Die Seite sagt offen, dass FORGE mit Claude Code gebaut ist (FAQ, Footer).

## Pixel-Schmiede (`landing/smithy-scene.ts`, `smithy.tsx`)
- Im Code gezeichnet, 116 Pixel hoch, in ganzen Schritten vergrößert (3 bis 8), 24 Bilder pro Sekunde. Ebenen `body` (beleuchtet) und `glow` (leuchtet selbst), dann Licht je Pixel in sechs Stufen mit Bayer-Raster. Helligkeit gemeinsam stufen, nicht je Farbkanal (sonst Grün- und Rotstich).
- Ablauf je Roboter: `idle`, `called` (Zettel fällt), `fetch`, `carry`, `work`, `ask` (hebt kurz die Hand), `deliver`, `back`.
- Der Zeiger ist nur eine Lichtquelle. Feuerfarben folgen dem Farbschema. „Weniger Bewegung“: ein Standbild.

## Live Stats
Zwei Fassungen abgelehnt (Kacheln mit Icons; eine Riesenzahl mit 14 gleich lauten Diagrammen: „unübersichtlich“). Jetzt vom Ganzen zum Detail: eine Fläche mit sechs Hauptzahlen als Reiter, darunter der Verlauf der gewählten (`Overview`), dann vier Gruppen gleicher Felder (`Group`, `Panel`): Wer, Womit, Wann, Im Detail. Erklärungen zu Zahlen nur als Titel beim Überfahren. `StatsSkeleton` nutzt dieselben Bausteine.

## Übriges
- Farbschemata sind aus `packages/protocol/src/design.ts` kopiert und färben die ganze Seite. Ab 2200 px wächst die Startseite mit (der Besitzer nutzt 3440 px).
- Linkvorschau `og-{de,en}.png`: Aufnahme des Einstiegs bei 1200x630 ohne Kopfzeile und Knöpfe (mit `site.mjs`), kein Skript. Nach Änderungen am Einstieg neu aufnehmen.

## Stolperfallen
- `useReducedMotion` aus motion führt zu React-Fehler 418, `useStill` nehmen. `layoutId` verrutscht in bewegten Flächen.
- `AnimatedNumber` rendert selbst `span`: Regeln wie `span:first-child` treffen es mit, direkte Kinder ansprechen.
- `next dev` startet beendete Kindprozesse neu und schreibt Blöcke in `AGENTS.md`.

## Prüfen
Alles in `apps/desktop/node_modules/.cache/forge-preview/` (nur lokal): `serve.ps1` startet den fertigen Build auf Port 4100 mit der Testdatenbank; `site.mjs <url> <b> <h> <ordner> <port> '<schritte>'` scrollt, klickt und nimmt Bildfolgen auf; `sheet.mjs` legt sie nebeneinander. Größen parallel mit eigenen Ports: 390, 1366x700, 1440, 3440 px, beide Sprachen, Chrome mit `--force-prefers-reduced-motion`. Zahlen brauchen Demodaten in der Testdatenbank (IDs `00000000-0000-4000-8000-0000000000…`).
