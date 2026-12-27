---
title: "Listen: Zeilen blenden beim Verschwinden aus, Rest rückt nach (LeavingRows, glideFrom, data-shatters)"
summary: "Wie der Baum „Geöffnet“ Sessions beim Schließen ausblendet und wie man das in anderen Listen nutzt; lesen, bevor man Zeilen in Listen entfernt oder animiert."
tags: ["ui","konvention","stolperfalle","sessions"]
updated: "2026-12-27T09:08:02.655Z"
---

Stand 2026-12-27. Wunsch des Besitzers: Eine Session, die per X aus der Seitenleiste geht, soll nicht einfach weg sein.

- `components/ui/leaving-rows.tsx`: Rahmen um eine Liste, deren Zeilen `data-glide="<schlüssel>"` tragen. `order` nennt alle gezeigten Schlüssel; nur wenn sie sich ändern, wird gemessen.
- Es hängt an der Liste, nicht am X. So gilt es für jeden Weg (X, Rechtsklick, Palette, Telefon, fertiger Agent, Zuklappen eines Projekts).
- Klassenkomponente mit Absicht: Nur `getSnapshotBeforeUpdate` sieht die Zeile, bevor React sie entfernt. Gezeigt wird danach eine Kopie ohne Rollen und `data-*`, damit Pfeiltasten, Strg+Tab und Tests sie nicht finden.
- Ablauf: Zeile blendet 170 ms nach links aus, nach 80 ms schließt der Rest die Lücke (`glideFrom` in `lib/page-morph.ts`, auch von `glide` benutzt). Nach links, weil ein Weg nach rechts im scrollenden Bereich einen Rollbalken aufblitzen ließe.
- `LeavingRows` muss auch bei leerer Liste gerendert bleiben, sonst verschwindet die letzte Zeile hart.
- Was mit Pixel-Splash gelöscht wird (`prepareShatter`), bekommt `data-shatters` und wird nicht zusätzlich ausgeblendet.
- `reshape: false`, sonst flackert die ganze Projektgruppe, weil sich ihre Höhe ändert.
