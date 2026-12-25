---
title: "Bewegung und Pixel-Effekte (page-morph, pixel-burst, PixelPick, PixelBar, DictationFire, data-see-through, @scenes)"
summary: "Wie Seitenwechsel morphen, Gelöschtes zerspringt, Auswahl, Balken und Diktat-Feuer in Pixeln aussehen und was der Transparenzmodus verlangt; lesen, bevor man Löschen, Auswahl, Seitenwechsel, Karten oder Pixel-Bilder baut."
tags: ["ui","konvention","stolperfalle","preview","tests"]
updated: "2026-12-25T14:35:55.313Z"
---

Auftrag des Besitzers (2026-12-25): kein bloßes Einblenden, sondern Morphs; Pixel-Art auch im Programm; Gelöschtes soll mit einem Pixel-Splash verschwinden; eine Auswahl bekommt einen Pixel-Hintergrund.

## Bausteine
- **Auswahl** `components/ui/pixel-pick.tsx`: Fläche hinter einer gleitenden Auswahl, Glut unten, oben frei für die Schrift. Neuer Wert in `pick` (oder `enter`) lässt sie aufflammen, danach steht sie still. Text darüber braucht `relative`.
- **Balken** `components/ui/pixel-bar.tsx`: Anteile als Quadrate, exakt nach Fläche (`pixelShares`). Genutzt im Verbrauch der Session.
- **Diktat** `components/workspace/voice-fire.ts`, `DictationFire.tsx`: Feuer auf der Oberkante der Eingabe, gespeist vom `AnalyserNode` aus `useDictation` (`voice`). Ersetzt den Regenbogen-Rahmen. An den runden Ecken kein Feuer: Quadrate neben einer Rundung wirken kaputt.
- **Projektkarten**: in Ruhe neutral, erst unter dem Zeiger Glut in der Projektfarbe. Abgelehnt („ganz schrecklich“): bunte, tropfende Pixelbänder oben auf jeder Karte, dazu Chips für Technologien und Tags.
- „Planen“ ist ein einzelner Schalter, aus heißt bauen. Abgelehnt: Umschalter Bauen/Planen.

## Transparenzmodus (`data-see-through` am `html`, `lib/design.ts`)
Hinter Seitenleiste, Titelleiste und Bars liegt der Desktop, hell oder dunkel. Feste Grautöne werden dort zu schwarzen Klötzen oder unsichtbar. Flächen direkt darauf bekommen `clear-ground`: dort sind Flächen-, Text- und Rahmenfarben aus der Schriftfarbe gemischt (Ende von `styles.css`). Was sonst keinen Kasten hat, bekommt eine feine Kante (`clear-card`). Neue Teile der Shell immer auch so ansehen.

## Seitenwechsel (`lib/page-morph.ts`, Stile in `styles.css`)
- Browser-View-Transitions. Der Store wechselt sofort, nur was der Hauptbereich zeigt, folgt mit dem Bild (`usePageMorph` in `App.tsx`). Dadurch gilt es für jeden Weg (Karte, Palette, Seitenleiste), ohne dass Aufrufer etwas tun.
- Marken: `data-shell`, `data-tile="<id>"` mit `data-tile-icon`/`data-tile-name`, im Kopf `data-open-icon`/`data-open-name`.
- `glide(bereich, änderung, settleMs)`: alles mit `data-glide` gleitet an den neuen Platz. React Query meldet Änderungen erst im nächsten Timer, dafür `settleMs`.
- Während der Änderung ruhen Frames (`requestAnimationFrame` kommt nie), Timer laufen: auf Elemente mit `setTimeout` warten.
- Bilder, die ihre Form ändern, mit `object-fit: none`: skaliert springen riesige Buchstaben ins Bild.
- Ohne View Transitions (jsdom, alte WebViews) oder mit reduzierter Bewegung wechselt die Ansicht direkt.

## Splash und Funken (`lib/pixel-burst.ts`)
- Alles Löschbare trägt `data-thing="<art>:<id>"`. `ConfirmDialog` mit `shatters="<art>:<id>"` lässt es nach Erfolg zerspringen. Neue Lösch-Dialoge bitte ebenso.
- Das Bild wird **vor** dem Aufruf genommen (`prepareShatter`), weil das Ereignis des Sidecars die Zeile oft vor der Antwort entfernt.
- `toast.celebrate` wirft Funken: nur für endgültig Erledigtes (Commit, Merge, alles gepusht).

## Pixel-Räume
`PixelScene`/`PixelUsage` (`components/ui/pixel-scene.tsx`) nutzen die Engine der Website über den Alias `@scenes` (`services/stats/src/components/landing`). Änderungen dort betreffen beide. Dort nichts importieren, was React lädt (`still.ts`): im Desktop nicht auflösbar. Auf der Website hat der Besitzer den Pixel-Übergang beim Seitenwechsel wieder entfernen lassen.

## Prüfen
In der Vorschau (Eintrag Shell-Redesign): `?glass` zeigt den Transparenzmodus vor buntem Grund, `?vt=110` hält nach Alt+V Übergänge bei 110 ms an, Alt+A simuliert neun Subagenten, das Mikrofon ist durch einen Tongenerator ersetzt (Strg+Leertaste). Sidecar-Tests brauchen das Node von FORGE (`%LOCALAPPDATA%/FORGE/runtime/node`), nicht ein älteres aus dem PATH.
