---
title: "Projektgruppen und Gruppenordner (group, renameGroup, ProjectFolders, Nicht erfasst, relocate)"
summary: "Wie Projekte in Gruppen eingeordnet werden, wie Gruppenordner im Standard-Projektordner entstehen und Projektordner mitziehen, der Abschnitt „Nicht erfasst“ und das Neu-Festlegen fehlender Projektordner; wichtig bei Änderungen an der Projektliste."
tags: ["ui","sidecar","telefon","projekte","stolperfalle"]
updated: "2026-12-27T16:52:11.267Z"
---

# Projektgruppen und Gruppenordner (group, renameGroup, ProjectFolders, Nicht erfasst, relocate)

Projekte haben ein Feld `group: string | null` (Protokoll `Project`, DB-Spalte `projects.group_name`, weil `group` ein SQL-Schlüsselwort ist). Gültiger Name: `ProjectGroup` (getrimmt, 1 bis 60 Zeichen).

## Sidecar: Gruppe
- Gruppen vergleichen ohne Groß/Klein. `ProjectManager.update` übernimmt beim Zuordnen die Schreibweise einer bestehenden Gruppe (`groupSpelling`, das eigene Projekt ausgenommen).
- `projects.renameGroup({from, to, moveFolders})`: benennt in allen Projekten um, legt mit bestehender Gruppe zusammen; `to: null` löst auf. Unbekannte Gruppe = NOT_FOUND (`assertGroup`, wird vor jeder Ordneraktion geprüft).
- Keine Gruppen-Tabelle: eine Gruppe existiert in ihren Projekten. Zusätzlich merkt sich der Sidecar lokal die Gruppen, für die er einen Ordner angelegt hat (`settings`-Zeile `groupFolders`, `Db.getLocalList`, kein Setting, nie synchronisiert). Daraus kommen leere Gruppen auch nach Neustart (`projects.groupFolders`).
- Worktrees bekommen keine eigene Gruppe; Telefon und Ziehen ordnen das Hauptprojekt ein (`parentId ?? id`).
- Sync: `ProjectItem.group` optional, fehlt es, bleibt die lokale Gruppe. Ordneraktionen laufen nie per Sync, nur über RPC mit `moveFolder`/`moveFolders`.

## Sidecar: Gruppenordner (`projects/project-folders.ts`, `ProjectFolders`, Services `folders`)
- Ordnername: `groupFolderName()` ersetzt `<>:"/\|?*` und Steuerzeichen durch `-`, entfernt führende Punkte (FORGE überspringt Punktordner) und Punkte/Leerzeichen am Ende, hängt an Gerätenamen (CON, NUL, COM1, LPT1, auch `nul.txt`) `_` an; nichts übrig = null.
- Verschoben wird nur ein Projekt, dessen Ordner direkt im Standard-Projektordner (`defaultProjectDir`) oder direkt in einem Gruppenordner liegt (Gruppenordner = Unterordner, dessen Name zu einer bekannten Gruppe passt). Unterordner wie `monorepo/packages/x` nie. Nicht: Worktrees, temporäre Chats, fehlende Ordner.
- Sperren (`busy`): laufende Claude-Sitzung (`sessions.listLive`) im Projekt oder seinen Worktrees, Agent-Worktrees (Kindprojekte), laufender Dev-Server (`DevServerService.isRunning`), Ziel existiert.
- `followMove`: DB-Pfad + `path_key`, `cwd` aller Sessions im alten Ordner, **Claude-Transkripte** (`~/.claude/projects/<cwd mit [^a-zA-Z0-9] → ->`, sonst findet `--resume` die Sitzung nicht mehr; Lifecycle wirft sonst cwdGone), Einträge in `~/.claude.json` `projects` (lokale MCP-Server; Schlüssel gibt es mit `\` und `/`, Trenner bleibt), danach `git worktree repair <verschobene Worktree-Pfade>`.
- Umbenennen: Ordner wird umbenannt (auch nur Groß/Klein); gibt es den Zielordner schon, ziehen die Projekte einzeln um. Auflösen: Projekte zurück in den Standard-Projektordner, leerer Gruppenordner wird gelöscht, sonst `note`. Beides scheitert vor jeder Änderung, wenn ein Projekt gesperrt ist.
- Handler `projects.update` verschiebt **zuerst** den Ordner (`moveFolder`), erst dann ändert sich die Gruppe.
- RPCs: `folderPlan`, `groupFolderInfo`, `groupFolders`, `createGroup` (legt Ordner an), `removeEmptyGroup`, `untracked`, `hideFolder`, `relocate`; `projects.import` nimmt `group` an.

## Nicht erfasst und fehlende Ordner
- `untracked()`: Ordner im Standard-Projektordner und in Gruppenordnern ohne FORGE-Projekt. Ausgelassen: Punktordner (.forge-worktrees, .forge-scratch), `$…`/System Volume Information, Gruppenordner selbst, verknüpfte Worktrees bekannter Projekte (`.git`-Datei → `<repo>/.git/worktrees/…`). Ausgeblendete: lokale Liste `hiddenFolders`. `missingProject`: ein fehlendes Projekt mit gleichem Ordnernamen (genau eins).
- `relocate(projectId, path)`: neuer Ordner für ein Projekt, das außerhalb von FORGE verschoben wurde; gleiche `followMove`-Kette, Duplikat = DUPLICATE_PROJECT.

## Desktop
- `lib/project-tree.ts`: `groupKey`, `groupNames`, `groupProjects`, `withEmptyGroups`.
- `ProjectsView`: leere Gruppen = `useProjectGroupDialogs.emptyGroups` ∪ `projects.groupFolders`. Banner `MissingFoldersBanner` (übernimmt eindeutige Funde auf einen Klick), Abschnitt `UntrackedFolders` unten (Key `:untracked` in `collapsedProjectGroups`, Anker `untracked-folders`). `projects.untracked` hat `staleTime: Infinity`, kein Fokus-Refetch; neu gelesen beim Öffnen der Seite (`refetchOnMount: "always"`) und wenn sich `projects.data` ändert (Structural Sharing), sonst über `refreshFolders`.
- Rückfrage: `setProjectGroup`/`moveProjectsToGroup` holen `projects.folderPlan` und fragen über `useProjectFolderDialogs.askMove` (Promise: move/keep/cancel; Dialog in `ProjectFolderDialogs.tsx`, gemountet in `ProjectGroupDialogs`). Gesperrte Ordner bleiben, nur die Gruppe ändert sich. Umbenennen/Auflösen-Dialoge haben einen Schalter für den Ordner (`groupFolderInfo`).
- „Ordner neu festlegen“: Karte (Knopf + Menü), Workspace-Banner, Palette (`relocate-*`); `RelocateDialog` schlägt Funde aus `untracked` vor. Palette außerdem `untracked-folders` und `untracked-<pfad>` (hinzufügen).
- Ziehen auf Gruppen (`project-drag.tsx`): Pointer-Events statt HTML5-Drag (Tauri-Datei-Drop schluckt HTML5-Drag unter WebView2). `preview_interact` kann nicht ziehen.
- UI im Browser prüfen: temporäre Seite unter `apps/desktop/.preview-*/` mit gemocktem `window.__TAURI_INTERNALS__` (Antworten direkt im Mock), vorher `localStorage["forge.language"]="de"` und `await rpc.start()`, dann `pnpm exec vite --port 1430`.

## Telefon
Werkzeug `project`: `group` (`group`, leer = heraus), `rename_group`, `dissolve_group`, `create_group`, `folders`, `add_folder`, `hide_folder`, `show_folder`, `relocate` (ohne `path` der gefundene Ordner). Liegt ein Ordner im Standard-Projektordner und fehlt `move_folder`, antwortet das Werkzeug mit einer Rückfrage; erst mit `move_folder` true/false wird ausgeführt.

## Test-Falle
Veraltet: Die hier früher genannte Testdatei für Telefonanrufe gibt es nicht mehr. Stand damals: Sie mockte RPCs; die Ordner-RPCs liefen über eine echte `ProjectFolders`-Instanz. Der Projektordner lag im Standard-Projektordner, deshalb fragte `group` ohne `moveFolder` nach.
