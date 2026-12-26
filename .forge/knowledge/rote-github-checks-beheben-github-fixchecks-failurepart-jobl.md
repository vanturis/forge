---
title: "Rote GitHub-Checks beheben (github.fixChecks, failurePart, jobLog, gh --allow-escape-sequences)"
summary: "Wie „Beheben“ am Pull Request die Logs der fehlgeschlagenen Checks holt, kürzt und an eine Session gibt; Eigenheiten von gh beim Lesen von Job-Logs."
tags: ["github","git","sessions","telefon","stolperfalle"]
updated: "2026-12-26T23:18:50.961Z"
---

Gebaut 2026-12-27. Knopf am PR im Git-Bereich, Rechtsklick auf den PR, Palette (`git-fix-checks`), macOS-Menü, Telefon und `forge_control` (`pull_request`, Aktion `fix_checks`). RPC `github.fixChecks`, Code in `packages/sidecar/src/github/checks.ts` und `fix-checks.ts`.

## Entscheidungen
- Die Session committet, **pusht aber nicht**: Der Nutzer sieht erst durch. Das steht im Tooltip und im Auftrag.
- Nur für offene Pull Requests des ausgecheckten Branches, nicht für rote Läufe auf `main` oder `dev` ohne PR.
- Logs gehen als Daten in den Auftrag (`asData`): Ein Build kann beliebigen Text ausgeben.
- Geplante Aufträge hat der Besitzer abgelehnt: PC und FORGE müssten dafür immer laufen.

## Eigenheiten von gh
- `gh run view --log-failed` liefert bei neueren Läufen „UNKNOWN STEP“ und das ganze Log. Deshalb `gh api repos/…/actions/jobs/<id>/logs` je Job; das geht auch, während andere Jobs des Laufs noch laufen.
- Neuere gh-Versionen (gesehen mit 2.102) verweigern Logs mit Farbcodes und verlangen `--allow-escape-sequences`, ältere kennen die Option nicht. `jobLog` versucht es erst ohne.
- Das Ende eines Logs ist nur Aufräumen. `failurePart` nimmt je fehlgeschlagenem Schritt den Befehl und die letzten Zeilen vor `##[error]`; reicht der Platz nicht, bleibt der erste Schritt, die übrigen scheitern oft nur daran.
- Bei laufenden Jobs ist `conclusion` ein leerer Text, nicht `null`.
