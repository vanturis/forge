---
title: "Sicherheitslücken prüfen: Dependabot zählt nur main, pnpm audit, Rust über OSV (overrides, Cargo.lock)"
summary: "Warum die Dependabot-Zahl beim Push auf dev nicht sinkt, wie man npm- und Rust-Abhängigkeiten selbst prüft und welche Rust-Meldungen sich nicht beheben lassen."
tags: ["github","release","stolperfalle","update","installer"]
updated: "2026-12-15T09:34:15.795Z"
---

# Sicherheitslücken in Abhängigkeiten (Stand 2026-12-15)

## Dependabot sieht nur main
Der Hinweis beim Push („GitHub found N vulnerabilities on the default branch“) und die Alerts unter Security > Dependabot beziehen sich auf **main**. Fixes auf `dev` schließen sie erst, wenn dev nach main übernommen ist (Eintrag dev-kanal-branch-dev-vorab-releases-update-kanal-dev-nach-ma). Vor dem Fixen deshalb prüfen, ob dev schon weiter ist: `gh api "repos/vanturis/forge/dependabot/alerts?state=open&per_page=100" --paginate` und die Versionen in den Lockfiles von dev vergleichen.

## npm (pnpm)
- Transitive Fixes stehen als `overrides` in `pnpm-workspace.yaml` (mit Kommentar: entfernen, sobald die Eltern sie selbst ziehen).
- Prüfen: `pnpm audit` im Repo-Root. `services/stats` hat eine eigene Lockfile, dort `pnpm audit --ignore-workspace` (ohne das prüft pnpm die Root-Lockfile).
- `pnpm --filter … up paket@^x` aktualisiert nebenbei weitere Patch-Versionen in der Lockfile; danach `pnpm lint`, `pnpm typecheck`, Tests.

## Rust (apps/desktop/src-tauri, apps/installer)
- `cargo audit` ist nicht installiert. Ersatz: Pakete aus `Cargo.lock` an `https://api.osv.dev/v1/querybatch` (Ökosystem `crates.io`) schicken, Details unter `/v1/vulns/<id>`. OSV findet deutlich mehr als Dependabot (Dependabot meldete nur `cookie`).
- Fix meist `cargo update -p <crate>`; bei zwei Versionen in der Lockfile `-p crate@version`.
- Installer: `ed25519-dalek` ist seit 2026-12-15 Version 3 (curve25519-dalek 5.1, RUSTSEC-2026-0620). API für `verify` in `apps/installer/src/releases.rs` unverändert; der Test `signature_of_a_real_release` prüft eine echte Release-Signatur.
- **Nicht behebbar, bewusst offen:** „unmaintained“-Hinweise (chrono, proc-macro-error, zbus_names, zvariant*) und glib 0.18 (RUSTSEC-2024-0429, unsound, erst 0.20 behoben). glib/zbus kommen über Tauri/GTK nur unter Linux; das ändert erst ein Tauri-Update.

## Tests unter Last
Läuft parallel ein `cargo check`/Build, brechen in `pnpm test` Git-lastige Sidecar-Tests (worktrees, removal, project-git, full-install) nach 5 s ab. Einzeln wiederholen, bevor man einen Fehler sucht.
