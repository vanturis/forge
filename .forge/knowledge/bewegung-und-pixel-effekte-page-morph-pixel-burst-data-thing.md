---
title: "Bewegung und Pixel-Effekte (page-morph, Activity, pixel-burst, PixelPick, iron-up, Diagramme, data-see-through, @scenes)"
summary: "Wie Seitenwechsel ruckelfrei morphen (keine View Transitions), Gelöschtes zerspringt, Auswahl, Diagramme und Diktat-Feuer in Pixeln aussehen und was der Transparenzmodus verlangt; lesen, bevor man Löschen, Auswahl, Seitenwechsel, Karten, Diagramme oder Pixel-Bilder baut."
tags: ["ui","konvention","stolperfalle","preview","performance"]
updated: "2026-12-25T21:07:47.340Z"
---

Auftrag des Besitzers (2026-12-25): kein bloßes Einblenden, sondern Morphs; Pixel-Art auch im Programm, aber „nicht zu viel und nicht übertrieben, professionell und clean“; Gelöschtes verschwindet mit Pixel-Splash; eine Auswahl bekommt einen Pixel-Hintergrund. Die Oberfläche muss dabei ohne Ruckeln laufen, jeder Klick zählt sofort.

## Bausteine
- **Auswahl** `components/ui/pixel-pick.tsx`: Fläche hinter einer gleitenden Auswahl. `from="bottom"` (Reiter, eingeklappte Leiste) oder `from="left"` (breite Zeile der Seitenleiste: Glut nur um das Symbol; über die ganze Breite fand der Besitzer es „komisch“). Neuer Wert in `pick` (oder `enter`) lässt sie aufflammen. Text darüber braucht `relative`.
- **Anteile** `components/ui/pixel-bar.tsx`: Quadrate, exakt nach Fläche (`pixelShares`), Farben `HEAT`.
- **Diagramme** `.iron-up`, `.iron-right`, `.iron-cold`, `.iron-col`, `.iron-grid` in `styles.css` (Tagesbericht, `usage-charts.tsx`), gleich gebaut in `services/stats/src/app/pages.css` (Stats-Seite). Glühendes Eisen in 4-px-Quadraten, Höhen in ganzen Quadraten (`squares`). **Keine Lücken zwischen den Quadraten per `mask`**: probiert, verschwimmt bei halben Pixeln und 125 % Skalierung. Säulen liegen mit CSS `round()` auf ganzen Pixeln. Wer eine Fassung ändert, zieht die andere nach.
- **Diktat** `voice-fire.ts`, `DictationFire.tsx`: Feuer auf der Oberkante der Eingabe. An runden Ecken kein Feuer.
- **Projektkarten**: in Ruhe neutral, Glut erst unter dem Zeiger. Abgelehnt: bunte Pixelbänder, Chips für Technologien und Tags.
- **FORGE-Karten** (`forge-highlight.tsx`) bleiben orange umrandet, auch als Zeile im Fokus-Modus (`forgeCall` in `focus-items.ts` trennt sie von Claudes Schritten). Neutral grau war falsch: „man muss gut erkennen, dass da was passiert“.
- „Planen“ ist ein einzelner Schalter. Abgelehnt: Umschalter Bauen/Planen.

## Pixel-Räume
- `PixelScene` (`components/ui/pixel-scene.tsx`) nutzt die Engine der Website über den Alias `@scenes` (`services/stats/src/components/landing`). Änderungen dort betreffen beide. Dort nichts importieren, was React lädt.
- Nur im Kopf der Seiten (`Page`, `room`). **Im leeren Chat keine Schmiede** (vom Besitzer entfernt: „unnötig, bisschen zu viel“).
- Das Bild richtet sich nach der Breite der Seite (`@container/page`), nicht des Fensters: `min(46%, 100% - 30rem, 40rem)`, damit Titel und Knöpfe frei bleiben; bei niedrigem Fenster (`tall`-Variante) wird oben abgeschnitten.
- `furnish` läuft bei jeder neuen Breite erneut: gemerkte Indizes (Röhre, Regal) dort begrenzen, sonst stürzt das Bild beim Verkleinern ab.
- Das Bild ruht hinter Einstellungen und Erweiterungen (die Unschärfe darüber würde sonst in jedem Bild neu gerechnet) und läuft nach dem Aufwachen einer Seite erst nach `WAKE_MS` weiter; das letzte Bild bleibt stehen.

## Transparenzmodus (`data-see-through` am `html`, `lib/design.ts`)
Hinter Seitenleiste, Titelleiste und Bars liegt der Desktop. Flächen direkt darauf bekommen `clear-ground` (Farben aus der Schriftfarbe gemischt), was sonst keinen Kasten hat `clear-card`. Die Seitenleiste ist nur hier ein eigenes Feld (`clear-panel`), sonst liegt sie flach auf dem Grund (Wunsch des Besitzers).

## Seitenwechsel (`lib/page-morph.ts`, neu 2026-12-25 abends)
- **Keine View Transitions des Browsers** (`document.startViewTransition`), nirgends im Programm. Sie halten das ganze Fenster an, bis die neue Ansicht steht, und verschlucken Klicks: gemessen kamen 1 bis 3 von 8 schnellen Klicks an. Der Besitzer meldete es als „laggt, man kann nicht direkt in einen anderen Punkt“.
- Stattdessen `Element.animate` nur mit `transform` und `opacity`: läuft auf dem Compositor weiter, auch wenn React arbeitet. Der Store wechselt sofort, nach 80 ms Ausgang folgt der Hauptbereich, in Häppchen gebaut und nach 150 ms erzwungen (warum: Eintrag „Tempo der Oberfläche“). Schnelle Klicks bauen nur die letzte Seite.
- Start, Projekte, Sessions und Tagesbericht bleiben gebaut (`Views` in `App.tsx`, React `Activity`), der Rest entsteht im Leerlauf. Folgen: Suchtext und Scrollstand bleiben erhalten; Effekte laufen bei jedem Aufwachen neu; was beim Mounten gelesen wurde (z. B. „heute“), muss der Effekt neu lesen; `document.querySelector` findet auch schlafende Seiten (Größe 0). Der Arbeitsbereich wird bewusst nicht behalten (Terminals, Vorschau).
- Marken: `data-shell`, `data-view="<ansicht>"`, `data-page-body`, `data-tile="<id>"` mit `data-tile-icon`/`-name`, im Kopf `data-open-icon`/`-name`. Projekt öffnen und schließen: eine Fläche wächst aus der Karte, Kopien von Icon und Name fliegen. `getComputedStyle` ist live: Werte vor dem Wechsel auslesen, danach ist das Original weg.
- **Doppeltes Aufpoppen:** Einblend-Animationen nie per CSS für die Dauer abschalten: `animation: none` wegzunehmen startet sie neu, ebenso `display: none` und zurück. `skipEntrances` beendet sie mit `finish()`. Neue Einblend-Keyframes in `ENTRANCES` eintragen.
- `glide(bereich, änderung, settleMs)`: alles mit `data-glide` gleitet (alte und neue Lage messen, dann verschieben). `settleMs` nur für Änderungen, die nicht sofort rendern.
- Einstellungen und Erweiterungen liegen über dem Menü: ein Klick auf einen Menüpunkt (`data-nav`, `navTargetAt`) führt direkt dorthin statt nur zu schließen (`MenuDialog`, `onPressOutside`).

## Splash und Funken (`lib/pixel-burst.ts`)
- Löschbares trägt `data-thing="<art>:<id>"`, `ConfirmDialog` mit `shatters="<art>:<id>"`. Das Bild wird **vor** dem Aufruf genommen (`prepareShatter`).
- `toast.celebrate` wirft Funken: nur für endgültig Erledigtes.

## Prüfen
Vorschau (Eintrag Shell-Redesign), `?glass` zeigt den Transparenzmodus. In `node_modules/.cache/forge-preview` (nur lokal): `go.sh` startet neu, `look.mjs <query> <BxH> <schritte.mjs>` fährt Chrome, `web.mjs` nimmt die Website auf. **Tempo nur am Produktions-Build messen** (der Dev-Build von React ist etwa dreimal so langsam): `pnpm exec vite build --minify false --outDir node_modules/.cache/forge-preview/dist-new`, dann `prod.sh dist-new nav.mjs` (Bildabstände und verlorene Klicks bei vierfacher Drossel) oder `moves.mjs` (Bewegungen in Zeitlupe als Bilder). Sidecar-Tests brauchen das Node von FORGE.
