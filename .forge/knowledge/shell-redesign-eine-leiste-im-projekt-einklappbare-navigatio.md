---
title: "Shell-Redesign: Projektleiste, Bereichsmenü, Entwürfe, Eingabeleiste, Maße, Fenstergrößen (Bar, narrow-window)"
summary: "Aufbau der Desktop-Oberfläche, zuletzt geändert am 2026-12-27: was wo liegt, welche Höhen, Ecken, Trennlinien und Fenstergrößen gelten. Vor jeder Änderung an Shell, Startseite, Projektseite, Eingabeleiste, Seitenleiste oder Einstellungen lesen."
tags: ["ui","konvention","stolperfalle","einstellungen","preview"]
updated: "2026-12-26T23:19:44.191Z"
---

# Shell-Redesign: Projektleiste, Bereichsmenü, Entwürfe, Eingabeleiste, Maße, Fenstergrößen (Bar, narrow-window)

Auftrag des Besitzers: modern und ruhig wie T3 Code, dazu Pixel-Art; der Chat bleibt groß. Dieser Eintrag geht älteren UI-Einträgen vor. Bewegung, Auswahl, Pixel-Effekte, Diagramme: eigener Eintrag (page-morph, pixel-burst, PICK_FRAME, iron-up).

## Projektleiste (`WorkspaceHeader.tsx`)
- **Links nur, wo man ist**: Projekt, Session. Ein Statuswort steht nur da, wenn etwas läuft oder klemmt; sonst im Tooltip des Titels.
- **Rechts der offene Bereich als ein Knopf mit Menü** (Chat, Agenten, Git, Dateien, Dev-Tools, Wissen), bei jeder Breite. Vorgabe des Besitzers (2026-12-26): „auf jeden Fall so“, **nie wieder alle Bereiche als Reihe**. Unter `@3xl` bleibt nur das Symbol. Die Punkte von Dev-Server und Testdatenbank stehen am Knopf, damit ein Absturz überall auffällt. **Immer da, nicht abschaltbar** (Vorgabe 2026-12-27): Der Schalter „Werkzeugleiste“ ist entfernt.
- **Daneben höchstens drei Aktionen**: „⋯“, Fokus, „+“.
- Die Projekteinstellungen stecken im Menü des Projektnamens; im Bereichsmenü nur, solange sie offen sind.
- Das Rechteprofil sitzt an der Eingabe (`ProfileMenu.tsx`).
- Abgelehnt: gelbe Zahlen-Pille, Kästen um Gruppen und eine Reihe aus zehn Symbolen ohne Namen („muss viel besser gehen“).
- Haarlinie nur außerhalb des Chats, dort löst sich der Verlauf selbst auf.

## Entwürfe im Baum „Geöffnet“ (`OpenSessions.tsx`, `stores/drafts.ts`, 2026-12-26)
- Ein Chat mit nicht gesendetem Text bleibt gelistet, auch wenn man das Projekt wechselt: neue Sessions mit dem Textanfang als Titel und der Marke „Entwurf“, bestehende Sessions mit der Marke, auch ohne laufenden Prozess. Verwerfen per X oder Rechtsklick, der Toast macht es rückgängig. Auch in der Palette und bei Strg+Tab.
- Je Projekt gibt es genau einen Entwurf für eine neue Session (Schlüssel `new:<projekt>:`). Entwürfe leben nur im Speicher und sind nach einem Neustart weg.
- Der Baum abonniert nur die Schlüssel (`unsentDrafts` mit `useShallow`), den Text liest die Zeile selbst. Sonst zeichnet jeder Tastendruck den ganzen Baum neu.
- Entwürfe stehen vor dem offenen Projekt in der Gruppenliste, sonst tauschen zwei Projekte beim Hin- und Herwechseln die Plätze.

## Projektseite (`ProjectsView.tsx`)
Zugeklappte Gruppen sind Kacheln mit den Mustern und Namen ihrer Projekte (direkt anklickbar), offene nehmen die ganze Breite. Strg+F springt auf Projekt- und Sessions-Seite in deren Suchfeld (`usePageSearch` in `lib/shortcuts.ts`), sonst öffnet sich die Suchleiste der WebView. Neue Seiten mit Suche ebenso.

## Eingabeleiste (`Composer.tsx`, `ComposerControls.tsx`)
„+“-Menü, Mikrofon, Planen, Rechteprofil; rechts `ModelPicker`, `EffortSlider` (Eisen in Pixeln, `effort-embers.ts`), runder Senden-Knopf. **Fast Mode hat keinen eigenen Knopf**: Schalter unten im Modell-Menü neben dem Effort (`FastMode.tsx`), Rechtsklick auf den Effort, ein Blitz am Modellnamen, wenn an. Abgelehnt: das Tempo-Menü 1×/1,5×/2× (1,5× war nur eine Effort-Stufe weniger, kein Modus des Anbieters). Keine Tastenhinweise. Der Chat läuft unscharf unter der Eingabe durch (`dock` in `ChatPanel.tsx`). Der Kontextbalken kommt erst ab 50 %.

## Fenstergrößen
- Kleinste Größe 900x600 (`tauri.conf.json` **und** `tauri.windows.conf.json`), damit das Fenster auf einen halben Full-HD-Bildschirm passt.
- Unter 1000 px klappt die Seitenleiste von selbst zur schmalen Leiste und kommt danach zurück (`lib/narrow-window.ts`); hat der Nutzer sie selbst eingeklappt, bleibt sie zu.
- `Page` ist ein Container `@container/page`: Seiten richten sich mit `@3xl/page:` usw. nach ihrer eigenen Breite, nicht mit `lg:` nach dem Fenster. Tabellen lassen auf schmalen Seiten Spalten weg.
- Vor dem Abschluss bei 900, 960, 1100, 1280 und 1920 px ansehen.

## Weiteres
- **Offene Anfragen** (`PendingRequests.tsx`): oben auf der Startseite und weiterhin im Chat (ausdrücklicher Wunsch).
- **Startseite nach Lage**: Anfragen, Laufendes, „Zuletzt bearbeitet“; Kacheln nie mit 0. Projekte listet sie bewusst nicht.
- **Menü „Ansicht“** (`ViewMenu`): untere Leiste, rechte Seitenleiste, teilen.
- **Einstellungen**: neue Einträge in `components/settings/settings-index.ts` (Suche und Palette).
- **Titelleiste** nur unter Windows (`TitleBar.tsx`); auf macOS und Linux sitzen Logo, Suche und Herz in der Seitenleiste, `AppButtons` in der Projektleiste.
- **Session in der Leiste**: `SessionBar.tsx` rendert per Portal in `bar-slots.tsx`; nur im Chat-Fenster (`detached`) eine eigene `Bar`.
- Vom Besitzer abgelehnt: eine Zusammenfassungszeile nach jedem Durchlauf; der Satz „Die KI meldet sich in dieser Session …“ unter Hintergrundaufgaben.

## Farben und Maße
- Neutrale Grautöne ohne Blau, flach, ohne Fasen. Dieselben Werte stehen in `styles.css`, im ersten Schema von `packages/protocol/src/design.ts` und in `apps/installer/ui/style.css`.
- Alles in einer `Bar` (52 px) ist höchstens 36 px hoch, 13 px Schrift. Orange nur am Symbol, am Rahmen der Auswahl, für Primäraktionen, in Diagrammen und an den FORGE-Karten im Chat.
- Keine Striche von Rand zu Rand: `rule-b/-t/-r`, `line-b/-t`. Keine farbigen Streifen am linken Rand.
- Nichts in der Leiste darf abgeschnitten werden: Text weicht, das Element bleibt. Der `@container` ist ein inneres `div`, nicht die `Bar`, sonst rechnen die Stufen auf dem Mac falsch.
- Seiten: höchstens 1500 px breit.

## Stolperfallen
- Kein `overflow-y-auto` um drehende Elemente (Claude-Zeichen in `WorkingIndicator`).
- `lib/presence.ts` ist die Anwesenheit des Fensters, nicht für UI-Helfer überschreiben. `InfoTip` braucht in Tests einen `TooltipProvider`.
- Gruppen im Baum „Geöffnet“ nicht mit `Collapse` animieren (Pfeiltasten-Reihenfolge).
- Jeder Push auf `dev` bricht den laufenden Release-Lauf ab. „The job was not acquired by Runner of type hosted“ ist kein Baufehler: `gh run rerun <id> --failed`.
- **Vorschau der ganzen App im Browser**: in `apps/desktop` `pnpm exec vite --config node_modules/.cache/forge-preview/vite.config.mjs`, Adresse `http://127.0.0.1:1430/preview.html` (`?mac` für macOS, `?glass` für Transparenz). Nach Änderungen am Protokoll oder Sidecar vorher `pnpm --filter @forge/sidecar build`. Beenden mit `taskkill /T` auf den Prozess am Port, `TaskStop` lässt Vite weiterlaufen.
