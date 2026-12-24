---
title: "Website-Design: Pixel-Schmiede, Räume je Unterseite (rooms-scene, PageHead), Header, Breite, Bänder, Stats"
summary: "Gestaltung von forge.vanturis.de: Regeln, was der Besitzer verlangt und abgelehnt hat, Pixel-Räume im Kopf jeder Unterseite, Header, Übergänge, Stolperfallen, Prüfen mit Bildfolgen. Vor jeder Änderung an Seiten oder CSS der Website lesen."
tags: ["stats","ui","konvention","stolperfalle","preview"]
updated: "2026-12-24T18:58:30.026Z"
---

# Design der Website (services/stats)

Geht bei Widerspruch dem Eintrag `statistik-dienst-services-stats-forge-stats-vanturis-de-cool` vor (dort: Technik, Deploy, Daten). Docs: eigener Eintrag „Docs der Website“.

## Auftrag des Besitzers
2026-12-23: „Du bist Grafikdesigner“, clean, starke Animationen, wenig Text, **eigene Idee, die zu FORGE passt**. Abgelehnt: statische Screenshots in Karten; großes App-Fenster; 3D-Logo mit Hammerschlag; Glutverlauf in Rippen, riesige Einzelwörter. Die Pixel-Schmiede: „sieht schon cool aus“.
2026-12-24: Alle Unterseiten sollen sein wie die Startseite, „das Design muss sich konstant durchziehen“, überall gleiche Inhaltsbreite. Zu den Räumen: „Die Grafiken oben sind richtig geil.“

**Lehre:** Er lehnt ab, was austauschbar wirkt. Erst fragen, was es nur bei FORGE gibt, dann zeichnen.

## Regeln
- **Bilder sind reines Bewegtbild**: keine Sprechblasen, Schilder oder Knöpfe darüber. Ausnahme: die Farbschemata.
- **Jede Unterseite beginnt mit einem Raum der Schmiede** (`PageHead`): Docs Bibliothek, Stats Messraum, Neuigkeiten Halle, Download Laderampe, 404 und Fehler Keller. Neue Seite: neuer Raum.
- **Abschnitte klar trennen**: abwechselnd `.band` (hellerer Grund, gerasterte Pixelkante). Nach dem Kopf folgt immer ein Band.
- **Eine Breite für alles:** `--page-width` in `globals.css` (1280, ab 2200 px 1640). Keine eigenen Maximalbreiten je Seite.
- **Header:** auf allen Seiten ohne Kasten, erst beim Scrollen mit. Punkte heißen „Stats“ und „Neuigkeiten“ (englisch „News“).
- **Sprachwahl nur mit Flaggen, Herz und Download gleich hoch** (36 px). Flaggen und Herz sind selbst gezeichnet (`components/pixel-art.tsx`). Abgelehnt: „EN | DE“ als Text, verkleinerte SVG-Flaggen neben dem Kürzel, kleines Herz ohne Fläche.
- Nichts darf beim Umschalten springen. Wenig Text. Boxen niedrig.
- **Schrift:** Mona Sans mit Breitenachse, Titel breit. Kein `tabular-nums` (Schreibmaschinen-Ziffern).
- Linksbündig, große Titel. Orange als Fläche nur bei Telefon-Karte und Schlussblock.
- Die Seite sagt offen, dass FORGE mit Claude Code gebaut ist und der Name ein Arbeitstitel ist (Footer, Docs).

## Pixelbilder (`components/landing`)
- `pixel-stage.ts`: gemeinsame Engine (Ebenen `body` beleuchtet und `glow` leuchtet selbst, Licht je Pixel mit Bayer-Raster, Roboter, Katze, Ablauf). `smithy-scene.ts`: Startseite, 116 Pixel hoch. `rooms-scene.ts`: Räume, 84 Pixel hoch, Möbel in der rechten Hälfte, links bleibt es dunkel für den Titel.
- `glow` liegt immer über `body`. Was vor etwas Leuchtendem stehen soll, muss die Glut darunter löschen (`robotBody` macht das), sonst läuft der Roboter hinter den Röhren.
- Helligkeit gemeinsam stufen, nicht je Farbkanal. Feuerfarben folgen dem Farbschema. „Weniger Bewegung“: ein Standbild.
- `@keyframes develop`: Bilder und Seitenwechsel lösen sich aus dem Raster.

## Stats
Abgelehnt: Kacheln mit Icons; eine Riesenzahl mit 14 gleich lauten Diagrammen. Jetzt: sechs Hauptzahlen als Reiter mit Verlauf (`Overview`), dann vier Gruppen (`Group`, `Panel`). `StatsSkeleton` nutzt dieselben Bausteine. Wie sie live bleiben: Eintrag zur Nutzungsstatistik.

## Stolperfallen
- `.band` ist `100vw` breit und damit breiter als das Fenster ohne Scrollleiste: `overflow-x: clip` an html und body verhindert seitliches Scrollen.
- `view-transition-name` auf der Kopfzeile schaltet deren Weichzeichner ab.
- `useReducedMotion` aus motion führt zu React-Fehler 418, `useStill` nehmen. `layoutId` verrutscht in bewegten Flächen.
- `AnimatedNumber` rendert selbst `span`: direkte Kinder ansprechen.
- `next dev` startet beendete Kindprozesse neu und schreibt Blöcke in `AGENTS.md`.
- Demodaten: `first_counters` leer lassen, sonst sind alle Summen 0.
- Linkvorschau `og-{de,en}.png`: Aufnahme des Einstiegs bei 1200x630, nach Änderungen am Einstieg neu aufnehmen.

## Prüfen
In `apps/desktop/node_modules/.cache/forge-preview/` (nur lokal): `site.mjs <url> <b> <h> <ordner> <port> '<schritte>'` nimmt Bildfolgen auf, `sheet.mjs` legt sie nebeneinander. Parallel mit eigenen Ports: 390, 1366x700, 1440, 3440 px, beide Sprachen.
