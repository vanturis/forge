---
title: "Claude verwaltet Projekte: manage_projects und remove_project (project-admin.ts, useProjectAdmin, confirmInChat)"
summary: "Wie die FORGE-Werkzeuge manage_projects und remove_project gebaut sind (über die RPC-Handler, Freigabekarte in jedem Profil, wer sie bekommt) und was man beim Erweitern beachten muss."
tags: ["forge-tools","projekte","sidecar","sessions","stolperfalle"]
updated: "2026-12-15T09:20:24.379Z"
---

# Claude verwaltet Projekte (seit 2026-12-15, Commit a8eb1e8)

Code: `packages/sidecar/src/sessions/project-admin.ts`, Einbindung in `forge-tools.ts` (`forgeSessionTools`, Feld `admin` in `ForgeToolDeps`), `session-service.ts` (`useProjectAdmin`, `confirmInChat`), `app.ts` (eine Zeile `sessions.useProjectAdmin(...)`). Tests: `test/project-admin.test.ts`, `test/session-service.test.ts`. Chat-Karten: `apps/desktop/src/components/workspace/forge-tool.ts` und `ForgeToolCard.tsx` (siehe Eintrag forge-werkzeuge-im-chat-karten-haengen-an-den-ergebnistexten: Ergebnistexte und Karten hängen zusammen).

## Entscheidungen
- **Alles über die RPC-Handler** (`invokeHandler(viaHandlers(), method, params)`), nicht über `ProjectManager` direkt. Grund: dieselben Prüfungen, Defaults, Gruppenordner, Sync und Events wie bei einem Klick in der Oberfläche. Wer eine Aktion ergänzt, ruft die passende RPC-Methode auf, nicht die Interna.
- **Wer die Werkzeuge bekommt:** nur Hauptsessions. Nicht Agenten (`parent` gesetzt, die arbeiten an einer Aufgabe im Worktree), nicht Projekte mit Tag `project-files-only` (dort fehlt auch `list_projects`). Gesetzt wird `admin` nur, wenn `useProjectAdmin` schon gelaufen ist; Sessions, die vorher starteten, haben die Werkzeuge nicht.
- **manage_projects** hat `autoAllow: false`: in Safe/Balanced fragt FORGE wie bei jedem Werkzeug, in Autonomous läuft es ohne Frage.
- **remove_project** hat `autoAllow: true`, fragt aber selbst über `confirmInChat` (Freigabekarte über `approvals.request`, `suppressAlwaysAllow: true`) **in jedem Profil, auch Autonomous**. autoAllow true, damit die CLI nicht vorher ein zweites Mal fragt. Session gestoppt = abgelehnt (denyPending).
- remove_project löscht den Ordner nur mit `delete_folder` (vorher `projects.removalInfo` auf `folderBlocker`), **nie das GitHub-Repo** (`deleteGitHubRepo: false`) und **nie das Projekt der eigenen Session** (`ownProjectId` = `parentId ?? id`), weil das Entfernen die eigene Session mitten im Werkzeugaufruf schließen würde.
- Kandidaten für Namenssuche: nur Hauptprojekte, keine Worktrees (`parentId`) und keine temporären Chats (`isTmpChat`). Suche über `byName` aus `project-refs.ts` (exakt, dann Teilname; mehrdeutig = Fehler mit Liste).
- `create` mit Gruppe: Zielordner ist der Gruppenordner (`projects.createGroup` liefert `path`), sonst `settings.defaultProjectDir`; fehlt beides, Fehler `manageNoDir`.
- `clone` akzeptiert `owner/name` und macht daraus eine GitHub-URL (`cloneUrl`).
- Gruppe ändern bei `update`: vorher `projects.folderPlan`; Ordner wandert nur mit `move_folder: true`, sonst steht im Ergebnis, wo der Ordner bleibt.

## Telefon
Das Telefon ruft die RPC-Methoden `projects.*` direkt auf, für diese Werkzeuge war dort nichts nötig. Neue RPC-Methoden trotzdem in `phone/coverage.ts` eintragen (Eintrag telefon-neue-features-anbinden-abdeckung-aller-rpc-methoden).

## Wirksam erst nach Update
Die Werkzeuge kommen aus dem Sidecar der installierten FORGE. Bis eine neue Version (dev-Vorabversion oder main-Release) installiert ist, hat eine laufende FORGE sie nicht.
