---
title: "Rote GitHub-Läufe: macOS ohne Rechner, retry.yml, CI-Fehler je Plattform (workflow_run, realpath, tempDir)"
summary: "Was hinter Fehler-Mails von GitHub zu Release, CI und Setup steckt, wie retry.yml Mac-Jobs neu startet, warum Pfade aus Einstellungen aufgelöst werden müssen und warum dev auch Linux baut."
tags: ["release","github-actions","github","tests","stolperfalle"]
updated: "2026-12-22T10:37:13.314Z"
---

# Rote GitHub-Läufe einordnen (Stand 2026-12-22)

Vorgabe des Besitzers (2026-12-22): Linux und macOS müssen genauso gut funktionieren wie Windows. Darum baut `release.yml` Linux jetzt auch für dev.

## macOS-Job „cancelled“ nach genau 15 Minuten, ohne Schritte
- Kein Build-Fehler: GitHub hatte keinen freien macOS-arm64-Rechner. Grund steht nur in den Annotations: `gh api repos/vanturis/forge/check-runs/<job-id>/annotations --jq '.[].message'` („not acquired by Runner“). Erkennbar auch an leerem `runner_name`.
- Folge: Der Lauf gilt als fehlgeschlagen (Mail), im Release fehlen die Dateien dieser Mac-Architektur.
- Von Hand: `gh run rerun <run-id> --failed` startet auch abgebrochene Jobs neu und hängt die Dateien an dasselbe Release (so bei 2.0.62-dev, hat geklappt).
- **Nie einen alten Lauf neu starten, während auf dem Branch ein neuerer baut:** Die concurrency-Gruppe bricht den neueren ab.
- `.github/workflows/retry.yml` macht das selbst, höchstens dreimal, mit dieser Prüfung. `workflow_run` liest GitHub nur aus **main**: Änderungen wirken erst nach „Dev nach Main“. Mails kommen je Fehlversuch trotzdem.

## CI (`ci.yml`)
- Läuft nur bei Pull Requests und von Hand, nicht beim Push auf dev. Plattformfehler auf dev fallen also erst auf mit `gh workflow run ci.yml --ref dev`.
- SDK-PRs von Dependabot scheitern an `ERR_PNPM_OUTDATED_LOCKFILE` (`packages/sidecar`, Lockfile liegt in der Wurzel).

## Pfade hinter Links (macOS `/var` → `/private/var`, Windows-Runner mit 8.3-TEMP)
- Projekte speichern den aufgelösten Pfad (`canonicalize`). **Pfade aus Einstellungen vor jedem Vergleich mit Projektpfaden ebenso auflösen.** `ProjectFolders.root()` tat das bis 2026-12-22 nicht: Mit verlinktem Projektordner zogen Projekte beim Gruppieren nicht um und bekannte Projekte standen unter „Nicht erfasst“.
- `tempDir()` in `test/helpers.ts` liefert den aufgelösten Pfad. Für das Verhalten mit Links gibt es einen eigenen Test in `project-folders.test.ts` (Junction).
- CI-Bedingung lokal nachstellen: TEMP und TMP auf eine Junction setzen, dann `pnpm exec vitest run <Datei>`.

## Setup (`setup.yml`)
`actions/setup-node@v5` schaltet den pnpm-Cache von selbst ein, wenn `package.json` `packageManager` nennt, und bricht ohne installiertes pnpm ab. Darum `package-manager-cache: false`.
