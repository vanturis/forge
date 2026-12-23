---
title: "Repo-Dokumentation zweisprachig (README.md englisch, README.de.md deutsch, Gebaut mit Claude Code, Screenshots, GIF)"
summary: "Wie README und Doku auf Englisch und Deutsch gepflegt werden, was in der README stehen muss und wie Screenshots und demo.gif ohne Tauri neu aufgenommen werden."
tags: ["konvention","i18n","release","github","preview"]
updated: "2026-12-23T11:00:26.697Z"
---

# Repo-Dokumentation zweisprachig

Englisch ist Standard.

- Englisch steht unter dem ursprünglichen Dateinamen, Deutsch unter `<name>.de.md` im selben Ordner: README, CONTRIBUTING, SECURITY, docs/ARCHITECTURE, docs/SECURITY, docs/TESTING, alle docs/adr/*.md, services/stats/README. Neue Dokumente in beiden Sprachen anlegen, Änderungen immer in beiden Dateien machen.
- Erste Zeile jeder Datei ist der Sprachumschalter mit SVG-Flaggen aus `.github/assets/flags/` (keine Emoji), Pfad relativ zur Ordnertiefe.
- Links zwischen Dokumenten zeigen auf die gleiche Sprache. Anker unterscheiden sich (`#built-with-claude-code` / `#gebaut-mit-claude-code`, `#development` / `#entwickeln`).
- Dateien, die mit festem Namen in den Installer gehen (NOTICE, THIRD_PARTY_LICENSES.md, THIRD_PARTY_NOTICES.md), bleiben eine Datei; NOTICE und THIRD_PARTY_LICENSES.md haben die deutsche Fassung unter dem englischen Text. THIRD_PARTY_NOTICES.md kommt aus `pnpm notices`.
- Issue-Vorlagen sind englisch mit dem Hinweis, dass Deutsch willkommen ist.
- Stil: knapp, keine Gedankenstriche als Satzzeichen, keine Werbesprache.

## README (seit 2026-12-23)
- **Vorgabe des Besitzers: offen sagen, dass FORGE mit Claude Code gebaut wurde.** Steht als Badge, im Einleitungstext, als eigener Abschnitt und in der Fußzeile. Nicht entfernen. Der Hinweis „unabhängiges Projekt, nicht mit Anthropic verbunden“ bleibt daneben stehen.
- Nur nachprüfbare Aussagen. Belege: `git log origin/main -i --grep="co-authored-by: claude"` (212 am 2026-12-23), Merges von `agent/…`, `.forge/knowledge`. Auto-Commits von FORGE tragen keine Co-Author-Zeile.
- Nicht „Safe by default“ schreiben: `defaultProfile` ist `autonomous`, und Regeln der Sperrliste lassen sich abschalten (`disabledPolicyRules`). Die Nutzungsstatistik ist standardmäßig an.

## Bilder
- Je Sprache `start`, `session`, `split`, `git`, `design` als `.webp` (2880x1800, Qualität 88): Deutsch in `.github/assets/screenshots/`, Englisch in `screenshots/en/`. `demo.gif` (1280x800, 17 Bilder, 30 s, 1,2 MB, englische Oberfläche) nutzen beide.
- Landingpage-Screenshots liegen getrennt in `services/stats/src/assets/app-{de,en}-*.webp` (Stand 2026-11-14, noch altes Design).

## Aufnehmen ohne Tauri
- Hilfsdateien in `apps/desktop/node_modules/.cache/forge-preview/` (ignoriert, nur auf diesem Rechner): `vite.readme.config.mjs` (Brücke auf Port 1430 mit Datenordner `data-readme`), `rpc.mjs` (RPC über die Brücke), `lang.mjs <de|en>`, `shoot.mjs <lang> <ordner> <dichte> <b> <h> <schritte.json> [port]` (Chrome headless per CDP: click, type, key, eval, shot), Schrittlisten `r-en.json`, `r-de.json`, `g.json` (GIF), `run-demo.mjs` (zwei echte Sessions), `webp.mjs`.
- Ablauf: `data` nach `data-readme` kopieren und die Kopie per SQLite bereinigen: Testsessions löschen, Pfade der Demoprojekte auf den heutigen Ordner setzen (in `data` steht noch `C:\Users\…\Documents\Coding\forge`), `usage-stats.json` löschen. Einstellungen: `usageStats`, `claudeUpdateOnStart`, `updateChecks`, `limitWarnings`, `uiSounds`, `desktopNotifications` = false. Sonst sendet die Demo Statistik oder aktualisiert Claude Code.
- Für die Startseite eine Session in `orbit-api` (Balanced) an einer Freigabe stehen lassen. Danach orbit-api zurücksetzen.
- Geteilte Ansicht braucht 1440 px Breite. Für das GIF deshalb 1440x900 bei Dichte 0.888889.
- Sprachwechsel per `lang.mjs`, nie zwei Sprachen gleichzeitig aufnehmen (die Einstellung ist gemeinsam).
- `chat_windows` muss in der Brücke `{ sessions: [], pinned: [] }` liefern.
- README wie auf GitHub ansehen: `gh api -X POST /markdown --input -` liefert HTML; Mermaid zeichnet nur GitHub selbst.
- Die FORGE-Sperrliste prüft auch Heredoc-Texte in Bash: Text mit gesperrten Git-Befehlen als Beispiel mit Write schreiben.
