---
title: "Bewegung und Pixel-Effekte (page-morph, pixel-burst, PixelPick, iron-up, Diagramme, data-see-through, @scenes)"
summary: "Wie Seitenwechsel morphen, Gelöschtes zerspringt, Auswahl, Diagramme und Diktat-Feuer in Pixeln aussehen und was der Transparenzmodus verlangt; lesen, bevor man Löschen, Auswahl, Seitenwechsel, Karten, Diagramme oder Pixel-Bilder baut."
tags: ["ui","konvention","stolperfalle","preview","tests"]
updated: "2026-12-25T15:18:24.249Z"
---

Auftrag des Besitzers (2026-12-25): kein bloßes Einblenden, sondern Morphs; Pixel-Art auch im Programm, aber „nicht zu viel und nicht übertrieben, professionell und clean“; Gelöschtes verschwindet mit Pixel-Splash; eine Auswahl bekommt einen Pixel-Hintergrund.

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

## Transparenzmodus (`data-see-through` am `html`, `lib/design.ts`)
Hinter Seitenleiste, Titelleiste und Bars liegt der Desktop. Flächen direkt darauf bekommen `clear-ground` (Farben aus der Schriftfarbe gemischt), was sonst keinen Kasten hat `clear-card`. Die Seitenleiste ist nur hier ein eigenes Feld (`clear-panel`), sonst liegt sie flach auf dem Grund (Wunsch des Besitzers).

## Seitenwechsel (`lib/page-morph.ts`)
- Browser-View-Transitions. Der Store wechselt sofort, der Hauptbereich folgt mit dem Bild (`usePageMorph` in `App.tsx`).
- Marken: `data-shell`, `data-view` (nur der Inhalt gleitet, der Rahmen steht), `data-tile="<id>"` mit `data-tile-icon`/`-name`, im Kopf `data-open-icon`/`-name`.
- **Doppeltes Aufpoppen (behoben 2026-12-25):** Einblend-Animationen im Hauptbereich nie per CSS für die Dauer des Übergangs abschalten: `animation: none` wegzunehmen startet sie neu. `skipEntrances` beendet sie mit `finish()`, auch für Nachgeladenes. Neue Einblend-Keyframes in `ENTRANCES` eintragen.
- Nachgeladene Seiten über `preloadable` in `App.tsx`: `lazy` allein zeigt beim ersten Mal das Skelett mitten im Übergang.
- `glide(bereich, änderung, settleMs)`: alles mit `data-glide` gleitet. Während der Änderung ruhen Frames, Timer laufen: mit `setTimeout` warten.
- Bilder, die ihre Form ändern, mit `object-fit: none`.

## Splash und Funken (`lib/pixel-burst.ts`)
- Löschbares trägt `data-thing="<art>:<id>"`, `ConfirmDialog` mit `shatters="<art>:<id>"`. Das Bild wird **vor** dem Aufruf genommen (`prepareShatter`).
- `toast.celebrate` wirft Funken: nur für endgültig Erledigtes.

## Prüfen
Vorschau (Eintrag Shell-Redesign), `?glass` zeigt den Transparenzmodus. In `node_modules/.cache/forge-preview` (nur lokal): `go.sh` startet neu (nach Codeänderungen nötig, sonst lädt `import("/src/…")` eine zweite Modulkopie), `look.mjs <query> <BxH> <schritte.mjs>` fährt Chrome, `web.mjs` nimmt die Website auf. Übergänge misst man mit `document.getAnimations()` je Frame. Sidecar-Tests brauchen das Node von FORGE.
