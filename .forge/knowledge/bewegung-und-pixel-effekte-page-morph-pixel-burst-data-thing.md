---
title: "Bewegung und Pixel-Effekte (page-morph, page-scenes, pixel-burst, PICK_FRAME, pixel-frame, iron-up, data-see-through)"
summary: "Wie Seitenwechsel ruckelfrei morphen, wie die Pixel-Bilder im Kopf der Seiten gebaut sind, Gelöschtes zerspringt, Auswahl und Diagramme in Pixeln aussehen; lesen, bevor man Löschen, Auswahl, Seitenwechsel, Karten, Diagramme oder Pixel-Bilder baut."
tags: ["ui","konvention","stolperfalle","preview","performance"]
updated: "2026-12-26T12:45:40.103Z"
---

Auftrag des Besitzers (2026-12-25): kein bloßes Einblenden, sondern Morphs; Pixel-Art auch im Programm, aber „nicht zu viel und nicht übertrieben, professionell und clean“; Gelöschtes verschwindet mit Pixel-Splash. Die Oberfläche muss dabei ohne Ruckeln laufen, jeder Klick zählt sofort.

## Bausteine
- **Auswahl: überall derselbe Rahmen wie in der Seitenleiste** (Vorgabe des Besitzers, 2026-12-26): `PICK_FRAME` und `ACTIVE_NAV` in `components/ui/bar.tsx`, gezeichnet von `.pixel-frame` in `styles.css`. Dünner Rahmen mit Ecken in Pixelstufen, warme ruhige Fläche, **keine Glut-Pixel innen**, nicht leuchtend. Gilt für Reiter (`TabBar`), Menüs der Fenster, Umschalter und „Planen“. Entweder auf dem Eintrag selbst (`ACTIVE_NAV`) oder auf einer Fläche, die dahinter gleitet (`PICK_FRAME`). Die offene Session im Baum „Geöffnet“ bleibt grau (`ACTIVE_TINT`).
- **Abgelehnt:** die Fläche mit Glut am unteren Rand als Auswahl („darf es nicht mehr geben“). `components/ui/pixel-pick.tsx` gibt es nur noch für die Projektkarten unter dem Zeiger.
- **Effort** (`EffortSlider`, `effort-embers.ts`): Max füllt den ganzen Balken. „Standard“ glimmt nur schwach, ist aber nie aus (Wunsch des Besitzers).
- **Anteile** `components/ui/pixel-bar.tsx`: Quadrate, exakt nach Fläche (`pixelShares`), Farben `HEAT`.
- **Diagramme** `.iron-up`, `.iron-right`, `.iron-cold`, `.iron-col`, `.iron-grid` in `styles.css` (Tagesbericht, `usage-charts.tsx`), gleich gebaut in `services/stats/src/app/pages.css`. Glühendes Eisen in 4-px-Quadraten, Höhen in ganzen Quadraten (`squares`). **Keine Lücken zwischen den Quadraten per `mask`**: verschwimmt bei halben Pixeln und 125 % Skalierung. Wer eine Fassung ändert, zieht die andere nach.
- **Diktat** `voice-fire.ts`, `DictationFire.tsx`: Feuer auf der Oberkante der Eingabe. An runden Ecken kein Feuer.
- **Projektkarten**: in Ruhe neutral, Glut erst unter dem Zeiger. Abgelehnt: bunte Pixelbänder, Chips für Technologien und Tags.
- **FORGE-Karten** (`forge-highlight.tsx`) bleiben orange umrandet, auch als Zeile im Fokus-Modus. Neutral grau war falsch.
- „Planen“ ist ein einzelner Schalter. Abgelehnt: Umschalter Bauen/Planen.

## Pixel-Bilder im Kopf der Seiten (`components/ui/page-scenes.ts`, Möbel in `page-props.ts`, neu 2026-12-26)
- Eigene Bilder für das Programm, **nicht die Räume der Website**: `start` (Werkstatt, Himmel und Uhr nach echter Zeit), `store` (Lager am Hafen, Projekte), `desks` (Büro der Roboter, Sessions), `chronicle` (Uhrenturm mit Papierstreifen, Tagesbericht). Neue Seite: neues Bild.
- **Jedes Bild ist ein ganzes Bild, kein Möbel steht zweimal darin.** Der erste Entwurf wiederholte Fenster, Regale und Tische nebeneinander, der Besitzer lehnte das ab („einfach alles immer dasselbe nebeneinander kopiert“). `arrange()` stellt eine Liste verschiedener Stücke von rechts auf; breitere Seiten zeigen mehr Stücke. Jeder Raum hat eine eigene Wand.
- Das Bild geht über die ganze Breite des Hauptbereichs. Hinter dem Titel ist es dunkel und unscharf (Maske und `backdrop-filter` in `.pixel-scene`), unten läuft es aus. Die Maske statt einer Farbe, damit es auch im Transparenzmodus passt. Mindestbreiten in Pixeln (340 px) halten den Untertitel auf schmalen Seiten lesbar.
- Bei niedrigem Fenster (`tall`-Variante) fehlen oben 11 Bildpixel: dort nichts Wichtiges zeichnen.
- Engine und Roboter kommen über den Alias `@scenes` von der Website (`pixel-stage.ts`). Änderungen dort betreffen beide. Dort nichts importieren, was React lädt.
- `glow` liegt immer über `body`: Was vor Leuchtendem steht, braucht `glowGone`.
- Rechenzeit: 2 bis 3 ms je Bild bei 1650 px. Viele Einzelpixel mit Winkelfunktionen (Zahnräder) nur 8-mal je Sekunde neu zeichnen und als Ebene behalten.
- **Im leeren Chat keine Schmiede** (vom Besitzer entfernt: „unnötig, bisschen zu viel“).
- Das Bild ruht hinter Einstellungen und Erweiterungen und läuft nach dem Aufwachen einer Seite erst nach `WAKE_MS` weiter.

## Transparenzmodus (`data-see-through` am `html`, `lib/design.ts`)
Hinter Seitenleiste, Titelleiste und Bars liegt der Desktop. Flächen direkt darauf bekommen `clear-ground` (Farben aus der Schriftfarbe gemischt), was sonst keinen Kasten hat `clear-card`. Die Seitenleiste ist nur hier ein eigenes Feld (`clear-panel`), sonst liegt sie flach auf dem Grund.

## Seitenwechsel (`lib/page-morph.ts`)
- **Keine View Transitions des Browsers**, nirgends im Programm. Sie halten das ganze Fenster an, bis die neue Ansicht steht, und verschlucken Klicks.
- Stattdessen `Element.animate` nur mit `transform` und `opacity`. Der Store wechselt sofort, nach 80 ms Ausgang folgt der Hauptbereich, in Häppchen gebaut und nach 150 ms erzwungen (warum: Eintrag „Tempo der Oberfläche“).
- Start, Projekte, Sessions und Tagesbericht bleiben gebaut (`Views` in `App.tsx`, React `Activity`). Folgen: Suchtext und Scrollstand bleiben erhalten; Effekte laufen bei jedem Aufwachen neu; was beim Mounten gelesen wurde (z. B. „heute“), muss der Effekt neu lesen; `document.querySelector` findet auch schlafende Seiten (Größe 0). Der Arbeitsbereich wird bewusst nicht behalten.
- Marken: `data-shell`, `data-view="<ansicht>"`, `data-page-body`, `data-tile="<id>"` mit `data-tile-icon`/`-name`, im Kopf `data-open-icon`/`-name`. `getComputedStyle` ist live: Werte vor dem Wechsel auslesen.
- **Doppeltes Aufpoppen:** Einblend-Animationen nie per CSS für die Dauer abschalten, das startet sie neu. `skipEntrances` beendet sie mit `finish()`. Neue Einblend-Keyframes in `ENTRANCES` eintragen.
- `glide(bereich, änderung, settleMs)`: alles mit `data-glide` gleitet. `settleMs` nur für Änderungen, die nicht sofort rendern.
- Einstellungen und Erweiterungen sperren alles dahinter: Klicks daneben, auch auf die Seitenleiste, tun nichts (`closeOnPressOutside={false}` in `MenuDialog`). Zu geht es nur mit X oder Escape. Wunsch des Besitzers (2026-12-26); das frühere Durchklicken auf einen Menüpunkt lehnte er ab, nicht wieder einbauen.

## Splash und Funken (`lib/pixel-burst.ts`)
- Löschbares trägt `data-thing="<art>:<id>"`, `ConfirmDialog` mit `shatters="<art>:<id>"`. Das Bild wird **vor** dem Aufruf genommen (`prepareShatter`).
- `toast.celebrate` wirft Funken: nur für endgültig Erledigtes.

## Prüfen
Vorschau (Eintrag Shell-Redesign), `?glass` zeigt den Transparenzmodus. In `node_modules/.cache/forge-preview` (nur lokal): `go.sh` startet neu, `look.mjs <query> <BxH> <schritte.mjs>` fährt Chrome, `heads.mjs` nimmt die Seitenköpfe in drei Breiten auf, `night.mjs` bei Nacht. Seiten in Skripten über `[data-nav=…]` wechseln (das Attribut in `Sidebar.tsx` ist nur dafür da): Nach einer Änderung liefert Vite den Store unter einer anderen Adresse, ein eigener `import` trifft dann eine zweite Instanz. **Tempo nur am Produktions-Build messen**: `pnpm exec vite build --minify false --outDir node_modules/.cache/forge-preview/dist-new`, dann `prod.sh dist-new nav.mjs` oder `moves.mjs`.
