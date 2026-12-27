---
title: "Logo, Banner, Screenshots und tour.gif neu erzeugen (logo.svg, Wortmarke, Social Preview, shots, Demo-Sessions)"
summary: "Wo Logo und Bilder überall stecken, welche Vorgaben für das Banner gelten und wie README-Screenshots, Bilder der Website-Doku und tour.gif mit echten Demo-Sessions neu entstehen."
tags: ["branding","release","installer","tauri","stolperfalle","preview"]
updated: "2026-12-27T12:56:29.907Z"
---

## Logo
- Quellen: `apps/desktop/src/assets/logo-mark.svg` (Marke) und `logo.svg` (App-Icon, enthält dieselben Pfade). Beide zusammen ändern, Kopie in `services/stats/src/app/icon.svg`.
- Wortmarke `forge-logo.png` gibt es nur als Raster, gleiche Datei in `apps/installer/ui/assets/`; daraus `services/stats/src/assets/forge-wordmark.png`. Das Seitenverhältnis steht in `Logo.tsx` und `apps/installer/ui/index.html`.
- App-Icons: `pnpm tauri icon src/assets/logo.svg`, danach die Ordner für Android und iOS löschen. NSIS-Bilder: `apps/desktop/src-tauri/installer/render.ps1`.
- Rendern mit sharp aus `next`: `createRequire(require.resolve("next/package.json"))("sharp")`. Kein PIL auf dem Rechner, ffmpeg ist da.

## Banner (Bild des Besitzers)
`.github/assets/banner.webp` und `social-preview.png` stammen von einem Bild des Besitzers. Nichts selbst umgestalten. Die Social Preview lädt der Besitzer selbst in den Repo-Einstellungen hoch. Die OG-Bilder der Website sind ein eigenes Motiv.

## Screenshots und tour.gif (zuletzt 2026-12-27)
Dieselben sechs Bilder (start, session, split, git, design, providers) in Deutsch und Englisch: `.github/assets/screenshots/` (2880 x 1800) und `services/stats/src/assets/shots/` (1600 x 1000). `tour.gif` ist ein Rundgang aus Einzelbildern (1280 x 800, 32 s, 1,4 MB). Alt-Text und Unterzeile in beiden READMEs müssen zum Inhalt passen.

Alles liegt lokal in `apps/desktop/node_modules/.cache/forge-preview` (nicht im Git, `pnpm install` von Grund auf löscht es):
1. `prep2.mjs` bereitet eine Kopie von `.forge-demo/data/forge.db` in `data-readme` vor, `vite.shots.config.mjs` startet Oberfläche und Sidecar auf Port 1430.
2. `demo2.mjs` startet echte Sessions (kostet etwas Kontingent bei Claude und Codex). Vorher nimbus auf den Commit vor dem Preisumschalter setzen (`b9a713c`), die alten Stände liegen unter `refs/demo/`.
3. `shoot.mjs` nimmt auf (`f-en.json`, `f-de.json`, für das GIF `g2.json` und `g3.json`), `lang.mjs` wechselt die Sprache, `webp2.mjs` legt ab.

## Stolperfallen
- Die Freigabe von Codex gibt es nur, solange der Demo-Sidecar läuft: alle Aufnahmen in beiden Sprachen vor dem Beenden machen.
- Antigravity muss auf dem PC angemeldet sein, sonst startet die dritte Session nicht und die Anbieter-Seite zeigt „Nicht angemeldet“ (so in den Bildern vom 2026-12-27).
- „Daneben öffnen“ gibt es erst ab 1440 px Fensterbreite: das Bild der geteilten Ansicht für das GIF verkleinern.
- Der Chat springt nach dem Öffnen ans Ende. Für den Anfang mehrmals `scrollTop = 0` setzen.
- `limitWarnings` aus, `designAsked` an und Meldungen per CSS ausblenden, sonst liegen Hinweise im Bild.
