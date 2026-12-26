---
title: "Projektseiten Git, Agenten, Dev-Tools: Aufbau und Regeln (GitCenter, useSync, nextStep, AgentsTab, git.commitFiles)"
summary: "Wie die Seiten Git, Agenten und Dev-Tools seit 2026-12-26 aufgebaut sind, welche RPCs Commit-Dateien und -Diffs liefern, Monorepo- und Merge-Eigenheiten; vor Änderungen an einer der drei Seiten lesen."
tags: ["git","ui","agenten","tests","stolperfalle"]
updated: "2026-12-26T13:39:43.002Z"
---

Neu gestaltet am 2026-12-26, weil der Besitzer alle drei Seiten unübersichtlich fand. Leitlinie: oben der Stand und **eine** naheliegende Aktion, Seltenes im Menü „⋯“ und im Rechtsklick, keine Kästen in Kästen.

## Git (`components/git/`)
- **Kopf** (`Sync.tsx`: `useSync`, `SyncButton`, `nextStep`): Branch-Menü, Abstand zu origin in Worten, rechts genau ein Knopf für den nächsten Schritt (Push, Pull, Abrufen, Veröffentlichen). Push geht vor Pull, weil Push neue Commits von origin selbst übernimmt. Der Knopf ist nicht orange, solange Änderungen offen sind: dann ist der Commit dran.
- **Reiter**: Änderungen, Verlauf, Branches (mit Tags). Der Reiter wird beim Öffnen einmal festgelegt (Änderungen, wenn es welche gibt) und springt danach nie von selbst um.
- `GitPanel` bleibt immer gemountet (bei anderen Reitern nur `hidden`): Remount bei „kein Repo“ würde den fehlgeschlagenen Status neu holen und die Bedingung im Kreis kippen; außerdem überlebt so die Commit-Nachricht den Reiterwechsel.
- Verlauf (`CommitGraph.tsx`): Die Lanes laufen durch die Tagesköpfe (Segmente der Vorzeile mit `toY === "bottom"`). Bei Suche oder Autorfilter kein Graph (Lanes wären falsch), nur Punkte. Tags kommen aus den `refs` der geladenen 200 Commits, ältere fehlen bewusst.
- Suche: Gruppe „Commits“ in der Palette (gleicher Query-Key und `LOG_LIMIT`), Klick ruft `openCommit(projectId, hash)`; `GitCenter` liest `commitRequest` und löscht ihn.
- Telefon: `git` mit Aktion `show`; sensible Dateien werden nicht vorgelesen.

## Agenten (`workspace/AgentsTab.tsx`)
Ohne Agent bleibt die Seite **eine Zeile** („Momentan läuft kein Agent“, ein Satz, Startknopf). Vorgabe des Besitzers, nicht wieder mit Erklärungen füllen. Mit Agenten eine Liste; ruht einer, steht „Abschließen“ da, sonst „Öffnen“.

## Dev-Tools (`devtools/DevToolsTab.tsx`, `ServicesSection.tsx`, `workspace/DevServer.tsx`)
Vier Kacheln (Dev-Server, Weitere Prozesse, Test-.env, Test-Datenbank) mit Stand und eigenem Schalter, die Auswahl trägt `PICK_FRAME`; darunter das Gewählte in voller Breite. Kein Seitenmenü mehr. `DevServerPanel` zeigt mit `service` die Ausgabe eines weiteren Prozesses. Was die KI damit kann: Eintrag „KI bedient FORGE“.

## RPCs
- `git.commitFiles` (Body und Dateien mit +/-), `git.commitDiff` (Diff einer Datei, `origPath` bei Umbenennung). Vergleich immer gegen den **ersten Elternteil**, Root-Commits gegen den leeren Baum (`git hash-object -t tree --stdin` mit leerer Eingabe).
- `--relative` ist nötig: Ist das Projekt ein Unterordner eines Repos, liefert `git diff` sonst Pfade relativ zur Repo-Wurzel und Dateien außerhalb des Projekts.
- `git diff --numstat -z` schreibt bei Umbenennungen einen leeren Pfad und danach alt/neu als eigene NUL-Felder (`parseCommitFiles`).
- Anzeige des Bodys ohne Trailer (`withoutTrailers`); „Nachricht kopieren“ nimmt den vollen Text.

## Tests und Ansehen
- jsdom kennt weder `ResizeObserver` (TabBar) noch `Element.scrollIntoView` (CommitGraph): in Tests stubben, siehe `GitCenter.test.tsx`.
- Ansehen mit der Vorschau der ganzen App (Eintrag Shell-Redesign), Demo-Projekte in `C:/tmp/demo`: `webshop` hat ein origin, Branches, drei Worktrees und drei weitere Prozesse.
