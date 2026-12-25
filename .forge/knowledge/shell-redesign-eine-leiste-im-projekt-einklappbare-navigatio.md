---
title: "Shell-Redesign: Projektleiste, Projektseite, Eingabeleiste, Maße, Linien (Bar, AreaTabs, ProfileMenu)"
summary: "Aufbau der Desktop-Oberfläche, zuletzt neu gestaltet am 2026-12-25: was wo liegt, welche Höhen, Ecken und Trennlinien gelten. Vor jeder Änderung an Shell, Startseite, Projektseite, Eingabeleiste, Seitenleiste oder Einstellungen lesen."
tags: ["ui","konvention","stolperfalle","einstellungen","preview"]
updated: "2026-12-25T13:54:21.014Z"
---

Auftrag des Besitzers: modern und ruhig wie T3 Code, dazu Pixel-Art; der Chat bleibt groß. Dieser Eintrag geht älteren UI-Einträgen vor. Bewegung und Pixel-Effekte: eigener Eintrag (page-morph, pixel-burst, PixelPick).

## Projektleiste (`WorkspaceHeader.tsx`, neu 2026-12-25)
- **Links nur, wo man ist**: Projekt, Session. Ein Statuswort steht nur da, wenn etwas läuft oder klemmt; sonst im Tooltip des Titels.
- **Mitte: die Bereiche als Wörter** (`AreaTabs.tsx`), hinter dem offenen eine Fläche mit Glut-Pixeln (`PixelPick`). Beide Seiten sind gleich breit (`flex-1 basis-0`), damit die Mitte beim Wechsel nicht springt. Unter `@4xl` ein Menü mit dem offenen Bereich.
- **Rechts höchstens drei Aktionen**: „⋯“, Fokus, „+“.
- Die Projekteinstellungen stecken im Menü des Projektnamens; als Reiter nur, solange sie offen sind.
- Das Rechteprofil sitzt an der Eingabe (`ProfileMenu.tsx`).
- Abgelehnt: gelbe Zahlen-Pille, Kästen um Gruppen und eine Reihe aus zehn Symbolen ohne Namen („muss viel besser gehen“).
- Haarlinie nur außerhalb des Chats, dort löst sich der Verlauf selbst auf.

## Projektseite (`ProjectsView.tsx`)
Zugeklappte Gruppen sind Kacheln mit den Mustern und Namen ihrer Projekte (direkt anklickbar), offene nehmen die ganze Breite. Vorher waren es nur Zeilen mit Strichen und viel Leere.

## Eingabeleiste (`Composer.tsx`, `ComposerControls.tsx`)
„+“-Menü, Mikrofon, Bauen/Planen, Rechteprofil; rechts `ModelPicker`, `EffortSlider` (Eisen in Pixeln, `effort-embers.ts`), `SpeedMenu`, runder Senden-Knopf. Keine Tastenhinweise. Der Chat läuft unscharf unter der Eingabe durch (`dock` in `ChatPanel.tsx`). Der Kontextbalken kommt erst ab 50 %.

## Weiteres
- **Offene Anfragen** (`PendingRequests.tsx`): oben auf der Startseite und weiterhin im Chat (ausdrücklicher Wunsch).
- **Startseite nach Lage**: Anfragen, Laufendes, „Zuletzt bearbeitet“; Kacheln nie mit 0. Projekte listet sie bewusst nicht.
- **Menü „Ansicht“** (`ViewMenu`): Werkzeugleiste, untere Leiste, rechte Seitenleiste, teilen.
- **Einstellungen**: neue Einträge in `components/settings/settings-index.ts` (Suche und Palette).
- **Titelleiste** nur unter Windows (`TitleBar.tsx`); auf macOS und Linux sitzen Logo, Suche und Herz in der Seitenleiste, `AppButtons` in der Projektleiste.
- **Session in der Leiste**: `SessionBar.tsx` rendert per Portal in `bar-slots.tsx`; nur im Chat-Fenster (`detached`) eine eigene `Bar`.
- Vom Besitzer abgelehnt: eine Zusammenfassungszeile nach jedem Durchlauf.

## Farben und Maße
- Neutrale Grautöne ohne Blau, flach, ohne Fasen. Dieselben Werte stehen in `styles.css`, im ersten Schema von `packages/protocol/src/design.ts` und in `apps/installer/ui/style.css`.
- Alles in einer `Bar` (52 px) ist höchstens 36 px hoch, 13 px Schrift. Gleitende Auswahl mit `PixelPick`, jede andere neutral grau; Orange sonst nur am Symbol und für Primäraktionen.
- Keine Striche von Rand zu Rand: `rule-b/-t/-r`, `line-b/-t`. Keine farbigen Streifen am linken Rand.
- Nichts in der Leiste darf abgeschnitten werden: Text weicht, das Element bleibt. Der `@container` ist ein inneres `div`, nicht die `Bar`, sonst rechnen die Stufen auf dem Mac falsch.
- Seiten: höchstens 1500 px breit.

## Stolperfallen
- Kein `overflow-y-auto` um drehende Elemente (Claude-Zeichen in `WorkingIndicator`).
- `lib/presence.ts` ist die Anwesenheit des Fensters, nicht für UI-Helfer überschreiben. `InfoTip` braucht in Tests einen `TooltipProvider`.
- Gruppen im Baum „Geöffnet“ nicht mit `Collapse` animieren (Pfeiltasten-Reihenfolge).
- Jeder Push auf `dev` bricht den laufenden Release-Lauf ab. „The job was not acquired by Runner of type hosted“ ist kein Baufehler: `gh run rerun <id> --failed`.
- **Vorschau der ganzen App im Browser**: in `apps/desktop` `pnpm exec vite --config node_modules/.cache/forge-preview/vite.config.mjs`, Adresse `http://127.0.0.1:1430/preview.html` (`?mac` für macOS). Nach Änderungen am Protokoll oder Sidecar vorher `pnpm --filter @forge/sidecar build`. Beenden mit `taskkill /T` auf den Prozess am Port, `TaskStop` lässt Vite weiterlaufen.
