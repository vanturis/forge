---
title: "Bewegung und Pixel-Effekte (page-morph, pixel-burst, PixelPick, data-thing, glide, PixelScene, @scenes)"
summary: "Wie Seitenwechsel morphen, wie Gelöschtes in Pixel zerspringt, wie eine Auswahl aussieht und wie die Pixel-Räume der Website im Programm laufen; lesen, bevor man Löschen, Auswahl, Seitenwechsel, Listen oder Pixel-Bilder baut."
tags: ["ui","konvention","stolperfalle","preview","tests"]
updated: "2026-12-25T13:54:02.896Z"
---

Auftrag des Besitzers (2026-12-25): kein bloßes Einblenden, sondern Morphs; Pixel-Art auch im Programm; Gelöschtes soll mit einem Pixel-Splash verschwinden; eine Auswahl bekommt einen Pixel-Hintergrund.

## Auswahl (`components/ui/pixel-pick.tsx`)
`PixelPick` ist die Fläche hinter einer gleitenden Auswahl: neutrale Platte mit Glut-Pixeln unten, oben frei für die Schrift. Neuer Wert in `pick` lässt sie einmal aufflammen, danach steht sie still (keine Dauerlast). Farbe kommt aus dem Akzent des Schemas. Genutzt in Navigation, `AreaTabs`, Bauen/Planen. Der Text darüber braucht `relative`. Ersetzt die frühere Glut-Linie unter dem offenen Bereich (`ember-line`).

## Seitenwechsel (`lib/page-morph.ts`, Stile am Ende von `styles.css`)
- Browser-View-Transitions. Der Store wechselt sofort, nur was der Hauptbereich zeigt, folgt mit dem Bild (`usePageMorph` in `App.tsx`). Dadurch gilt es für jeden Weg (Karte, Palette, Seitenleiste), ohne dass Aufrufer etwas tun.
- Projekt öffnen und schließen: Karte wird zum Arbeitsbereich. Marken: `data-shell`, `data-tile="<id>"` mit `data-tile-icon`/`data-tile-name`, im Kopf `data-open-icon`/`data-open-name`.
- `glide(bereich, änderung, settleMs)`: alles mit `data-glide` gleitet an den neuen Platz. React Query meldet Änderungen erst im nächsten Timer, dafür `settleMs`.
- Während der Änderung ruhen Frames (`requestAnimationFrame` kommt nie), Timer laufen: auf Elemente mit `setTimeout` warten.
- Bilder, die ihre Form ändern, mit `object-fit: none`: skaliert springen riesige Buchstaben ins Bild.
- Ohne View Transitions (jsdom, alte WebViews) oder mit reduzierter Bewegung wechselt die Ansicht direkt.

## Splash und Funken (`lib/pixel-burst.ts`)
- Alles Löschbare trägt `data-thing="<art>:<id>"`. `ConfirmDialog` mit `shatters="<art>:<id>"` lässt es nach Erfolg zerspringen. Neue Lösch-Dialoge bitte ebenso. Genutzt für Projekte, Sessions, Agenten, Vorlagen, Wissen, MCP-Server.
- Das Bild wird **vor** dem Aufruf genommen (`prepareShatter`), weil das Ereignis des Sidecars die Zeile oft vor der Antwort entfernt.
- `toast.celebrate` wirft Funken: nur für endgültig Erledigtes (Commit, Merge, alles gepusht).

## Pixel-Räume
`PixelScene`/`PixelUsage` (`components/ui/pixel-scene.tsx`) nutzen die Engine der Website über den Alias `@scenes` (`services/stats/src/components/landing`). Änderungen dort betreffen beide. Dort nichts importieren, was React lädt (`still.ts`): im Desktop nicht auflösbar. Auf der Website hat der Besitzer den Pixel-Übergang beim Seitenwechsel wieder entfernen lassen.

## Prüfen
In der Vorschau (Eintrag Shell-Redesign) hält `?vt=110` nach Alt+V Übergänge bei 110 ms an. Alt+A simuliert neun Subagenten. Sidecar-Tests brauchen das Node von FORGE (`%LOCALAPPDATA%/FORGE/runtime/node`), nicht ein älteres aus dem PATH.
