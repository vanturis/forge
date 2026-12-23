---
title: "Repo-Dokumentation zweisprachig (README.md englisch, README.de.md deutsch, Gebaut mit Claude Code, Screenshots, GIF)"
summary: "Wie README und Doku auf Englisch und Deutsch gepflegt werden, was in der README stehen muss und wie Screenshots, tour.gif, Banner und Linkvorschau ohne Tauri neu entstehen."
tags: ["konvention","i18n","release","github","preview"]
updated: "2026-12-23T19:51:59.191Z"
---

# Repo-Dokumentation zweisprachig

Englisch ist Standard.

- Englisch steht unter dem ursprünglichen Dateinamen, Deutsch unter `<name>.de.md` im selben Ordner. Neue Dokumente in beiden Sprachen anlegen, Änderungen immer in beiden Dateien machen.
- Erste Zeile jeder Datei ist der Sprachumschalter mit SVG-Flaggen aus `.github/assets/flags/` (keine Emoji), Pfad relativ zur Ordnertiefe.
- Links zwischen Dokumenten zeigen auf die gleiche Sprache. Anker unterscheiden sich (`#built-with-claude-code` / `#gebaut-mit-claude-code`, `#development` / `#entwickeln`).
- NOTICE, THIRD_PARTY_LICENSES.md und THIRD_PARTY_NOTICES.md bleiben eine Datei (gehen mit festem Namen in den Installer). THIRD_PARTY_NOTICES.md kommt aus `pnpm notices`.
- Issue-Vorlagen sind englisch mit dem Hinweis, dass Deutsch willkommen ist.
- Stil: knapp, keine Gedankenstriche als Satzzeichen, keine Werbesprache.

## README
- **Offen sagen, dass FORGE mit Claude Code gebaut wurde** (Vorgabe des Besitzers, 2026-12-23): Badge, Einleitung, eigener Abschnitt, Fußzeile. Nicht entfernen.
- **FORGE ist nicht mehr „für Claude Code“** (Vorgabe vom selben Tag): README, Banner, Website, Installer, App- und Repo-Beschreibung nennen Claude Code, Codex und Antigravity. „Claude“ steht nur noch, wo es wirklich nur Claude betrifft (Remote-Steuerung, Diktat, Klassifikator von Auto).
- Nur nachprüfbare Aussagen. Nicht „Safe by default“ schreiben: `defaultProfile` ist `autonomous`. Die Nutzungsstatistik ist standardmäßig an.

## Banner
- `.github/assets/banner.webp` (1774x887) ist die Pixel-Art des Besitzers. Am 2026-12-23 wurden auf seinen Wunsch nur die Texte ersetzt. Die Szene nicht umgestalten.
- `banner.mjs <quelle> <ziel.png>` im Hilfsordner unten zeichnet die Texte in Chrome (Rubik 600 im 3-Pixel-Raster, Chip in Bahnschrift). Quelle ist die Fassung aus Commit `0f556fb`. Daraus `social-preview.png` (1280x640).
- Das Vorschaubild auf GitHub lädt nur der Besitzer hoch (Settings, General, Social preview), dafür gibt es keine API.

## Bilder
- Je Sprache `start`, `session`, `split`, `git`, `design`, `providers` als `.webp` (2880x1800, Qualität 88): Deutsch in `.github/assets/screenshots/`, Englisch in `screenshots/en/`. `tour.gif` (1280x800, 32 s, 1,3 MB, englische Oberfläche) nutzen beide.
- Website: `services/stats/src/assets/shots/start-{de,en}-1600.webp` (nur strukturierte Daten) und `og-{de,en}.png` (Einstieg bei 1200x630 ohne Navigation und Knöpfe, mit `sitepng.mjs`).
- **Nie das Fenster „Erweiterungen“ aufnehmen:** Es zeigt die echten MCP-Server des Besitzers mit internen Adressen. Vor dem Committen jedes Bild ansehen.

## Aufnehmen ohne Tauri
- Hilfsdateien in `apps/desktop/node_modules/.cache/forge-preview/` (ignoriert, nur auf diesem Rechner): `vite.readme.config.mjs` (Brücke auf Port 1430, Datenordner `data-readme`), `rpc.mjs`, `prep.mjs` (bereinigt die Kopie), `run-demo.mjs` (drei echte Sessions: Claude mit Codex als Prüfer, Codex mit wartender Freigabe, Antigravity), `auto-allow.mjs` (erlaubt alles außer der Installation), `lang.mjs <de|en>`, `shoot.mjs <lang> <ordner> <dichte> <b> <h> <schritte.json> [port]`, Schrittlisten `r-en.json`, `r-de.json`, `g.json` (GIF), `webp.mjs`, `sheet2.mjs` (Kontaktbogen).
- Ablauf: `data` nach `data-readme` kopieren, `prep.mjs`, Vite starten, `run-demo.mjs` und `auto-allow.mjs` parallel, dann aufnehmen. `prep.mjs` schaltet Statistik, Updates und Hinweise ab, sonst sendet die Demo echte Zahlen.
- Demoprojekte `.forge-demo/projects/{nimbus,orbit-api}`: `nimbus` vorher auf `b9a713c` zurücksetzen, `orbit-api` mit `git stash -u` leeren (`git clean -f` sperrt FORGE).
- Nach dem Sprachwechsel `providers.usage` mit `refresh` aufrufen. Nie zwei Sprachen gleichzeitig aufnehmen.
- Geteilte Ansicht braucht 1440 px Breite. Für das GIF deshalb 1440x900 bei Dichte 0.888889. In `list.txt` für ffmpeg `0.7` schreiben, nicht `.7`.
- Danach die Demo-Sessions mit `sessions.delete` und `deleteTranscript` löschen, sonst bleiben sie in Codex und Antigravity stehen, und den Vertrauenseintrag des Demoprojekts aus `~/.codex/config.toml` nehmen.
- README wie auf GitHub ansehen: `gh api -X POST /markdown --input -` liefert HTML; Mermaid zeichnet nur GitHub selbst.
