---
title: "Rote GitHub-Läufe: macOS ohne Rechner, retry.yml, CI-Fehler je Plattform (workflow_run, rerun --failed)"
summary: "Was hinter Fehler-Mails von GitHub zu Release, CI und Setup steckt, wie retry.yml Mac-Jobs neu startet und warum Linux seit 2026-12-22 auch in Dev-Builds gebaut wird."
tags: ["release","github-actions","github","tests","stolperfalle"]
updated: "2026-12-22T10:23:44.064Z"
---

# Rote GitHub-Läufe einordnen (Stand 2026-12-22)

Vorgabe des Besitzers (2026-12-22): Linux und macOS müssen genauso gut funktionieren wie Windows. Darum baut `release.yml` Linux jetzt auch für dev. Das ersetzt die ältere Entscheidung „kein Linux-Job auf dev“ in [[dev-kanal-branch-dev-vorab-releases-update-kanal-dev-nach-ma]].

## macOS-Job „cancelled“ nach genau 15 Minuten, ohne Schritte
- Kein Build-Fehler: GitHub hatte keinen freien macOS-arm64-Rechner. Grund steht nur in den Annotations: `gh api repos/vanturis/forge/check-runs/<job-id>/annotations --jq '.[].message'` („not acquired by Runner“). Erkennbar auch an leerem `runner_name`.
- Folge: Der Lauf gilt als fehlgeschlagen (Mail), im Release fehlen die Dateien dieser Mac-Architektur.
- Von Hand: `gh run rerun <run-id> --failed` startet auch abgebrochene Jobs neu und hängt die Dateien an dasselbe Release.
- **Nie einen alten Lauf neu starten, während auf dem Branch ein neuerer baut:** Die concurrency-Gruppe bricht den neueren ab.
- `.github/workflows/retry.yml` macht das selbst, höchstens dreimal, mit dieser Prüfung. `workflow_run` liest GitHub nur aus **main**: Änderungen wirken erst nach „Dev nach Main“. Mails kommen je Fehlversuch trotzdem.

## CI (`ci.yml`)
- Läuft nur bei Pull Requests und von Hand, nicht beim Push auf dev. Plattformfehler auf dev fallen also erst auf mit `gh workflow run ci.yml --ref dev`.
- Pfade in Tests nie mit `os.tmpdir()` direkt vergleichen: auf macOS ist `/var` ein Link auf `/private/var`, auf Windows-Runnern ist TEMP ein 8.3-Name. `realpathSync.native(...)` nehmen. Lokal nachstellen: TEMP und TMP auf eine Junction setzen.
- SDK-PRs von Dependabot scheitern an `ERR_PNPM_OUTDATED_LOCKFILE` (`packages/sidecar`, Lockfile liegt in der Wurzel).

## Setup (`setup.yml`)
`actions/setup-node@v5` schaltet den pnpm-Cache von selbst ein, wenn `package.json` `packageManager` nennt, und bricht ohne installiertes pnpm ab. Darum `package-manager-cache: false`.
