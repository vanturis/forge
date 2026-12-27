---
title: "Dauer-Animationen und Sparmodus: Takt begrenzen, lowPower, useStill, Last messen (load.mjs)"
summary: "Was Dauer-Animationen kosten, warum sie in Stufen laufen, wie der Sparmodus für langsame PCs gebaut ist und wie man die Last misst; vor jeder neuen Animation, die lange läuft, und bei neuen Unschärfen lesen."
tags: ["performance","ui","einstellungen","stolperfalle","telefon","konvention"]
updated: "2026-12-27T09:18:14.773Z"
---

Stand 2026-12-27. Auftrag des Besitzers: FORGE soll auf schwachen PCs sauber laufen, alles soll weiter gehen und clean aussehen.

## Regeln
- **Was läuft, solange eine Session arbeitet, bekommt `steps()` mit etwa 20 bis 25 Stufen je Sekunde** (`focus-shine`, `animate-soft-pulse`, `animate-spin-slow`, `ultrathink-text`). Mit `linear` oder `ease` zeichnet der Browser jedes Bild des Bildschirms neu, beim Besitzer 143 je Sekunde. Auch ein 6-px-Punkt kostet dann viel.
- **Zeichenschleifen warten per `setTimeout` und fragen erst dann nach einem Bild** (`play` in `pixel-stage.ts`, `EffortSlider`). Ein `requestAnimationFrame`, das die meisten Bilder verwirft, weckt den Browser trotzdem jedes Mal. `play` nutzt auch die Website.
- **Bilder, die sich dauernd bewegen, fragen `useStill()`** (`lib/design.ts`): Sparmodus oder reduzierte Bewegung. Steht ein Bild still und sein Wert ändert sich, `Picture.settle()` aufrufen.
- **Neue Unschärfe:** `[data-low-power]` am Ende von `styles.css` schaltet jeden `backdrop-filter` ab. Ist die Fläche ohne Unschärfe zu durchsichtig, dort deckend machen (wie `.dock-veil`).

## Sparmodus (`settings.lowPower`)
- Schalter unter Einstellungen, Design, Leistung; Palette und Suche über `SETTING_TOGGLES`; Telefon `low_power` in `forge_settings`.
- **Gilt nur für diesen Rechner** (`LOCAL_SETTINGS` im Sync), weil er von der Hardware abhängt. Liegt auch in `localStorage` (`forge.lowPower`), damit der Start gleich richtig aussieht.
- Die Transparenz ist dann aus, die gewählte Stufe bleibt gespeichert.
- `LowPowerOffer` bietet ihn einmal je Rechner an: höchstens 4 Kerne, höchstens 4 GB (`deviceMemory`, nur Chromium) oder keine Grafikkarte (`lib/slow-computer.ts`). Schaltet nie von selbst ein.

## Gemessen (Produktions-Build, headless, 60 Hz, 1400x900, Anteil eines Kerns, Renderer plus GPU-Prozess, je ein Lauf)
| Lage | vorher | jetzt | Sparmodus |
|---|---|---|---|
| Startseite | 16 | 12 | 0 |
| Chat ruhig | 13 | 9 | 0 |
| Chat mit Lichtlauf | 41 | 19 | 3 |
| Chat mit pulsierendem Punkt | 31 | 13 | 5 |

Bei 143 Hz ist der Abstand vermutlich größer, gemessen ist das nicht. Auf schwacher Hardware wurde nicht gemessen. Echte App vorher, eine Session arbeitet, 143 Hz: rund 60 %.

## Messen
`node_modules/.cache/forge-preview/load.mjs` (nur lokal): erst Produktions-Build in `dist-new`, dann `prod.sh dist-new load.mjs`, mit `LOW=1` davor im Sparmodus (danach in den Vorschau-Daten wieder ausschalten). Speicher ist nicht der Engpass: App rund 300 MB, Hintergrunddienst 117 MB.
