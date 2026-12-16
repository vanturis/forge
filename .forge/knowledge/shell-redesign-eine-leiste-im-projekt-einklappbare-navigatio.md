---
title: "Shell-Redesign: eine Leiste im Projekt, Navigation, Maße, Linien, Einblenden (Bar, BarNote, line-b, stagger, uiSounds)"
summary: "Aufbau der Desktop-Oberfläche seit dem Redesign vom 2026-12-14: was wo liegt, welche Höhen, Ecken und Trennlinien gelten, wie Inhalte einblenden und welche Bausteine dafür da sind. Vor jeder Änderung an Shell, Projektkopf, Seitenleiste, Reitern oder neuen Seiten lesen."
tags: ["ui","konvention","stolperfalle","einstellungen","preview"]
updated: "2026-12-16T17:16:32.454Z"
---

# Shell-Redesign vom 2026-12-14

Auftrag des Besitzers: komplettes Redesign, weil Designs durchmischt waren (über dem Chat lagen Titelleiste, Projektkopf, Reiter-Schale und Session-Leiste in vier Stilen). Einzige Vorgabe: der Chat bzw. Hauptbereich bleibt groß. Er hat ein Beispielbild geliefert (Hamburger links, eine Leiste mit Projekt, Reitern, Session, „Neu“). Der Chat selbst bleibt im Shell-Stil von Claude Code.

Dieser Eintrag ersetzt in den älteren Einträgen „Design nach der Claude-Karte“ und „UI-Design: Formensprache“: Hauptnavigation als orange Pills, `Button` als Pill, `rounded-md` 10 px, Projektkopf `h-14` plus Reiterzeile plus Session-Leiste, „keine Trennlinie unter dem Projektkopf“, „Suchfeld und Herz bleiben in der Seitenleiste“, Schnellstart-Kacheln oben auf der Startseite. Schriftskala, Farben, Schatten und die Claude-Karte gelten weiter.

## Was wo liegt
- **Titelleiste (nur Windows, `TitleBar.tsx`)**: links Hamburger (`SidebarToggle`, Icon `Menu`, ausdrücklich so gewünscht) und Logo, in der Mitte die Suche (`SearchField compact`), rechts Layout-Schalter des Projekts (Slot `InTitleBar`), Sync, Telefon, Pin, Herz (`SupportButton bare`), Fensterknöpfe. Ohne eigene Titelleiste (macOS, Linux) sitzen Logo, Schalter, Suche und Herz oben in der Seitenleiste, Layout-Schalter, Remote und Sync/Pin/Telefon (`AppButtons`) rechts in der Projektleiste.
- **Seitenleiste (`Sidebar.tsx`)**: 248 px, einklappbar auf eine Schiene von 56 px (`sidebarCollapsed`, `toggleSidebar` in `stores/ui.ts`, gespeichert in `forge.ui`; Strg+B, Palette-Aktion `sidebar`, macOS-Menü, Rechtsklick). Breiten als `SIDEBAR_WIDTH`/`SIDEBAR_RAIL_WIDTH` im Store, `useNarrow` rechnet damit. Schiene: Navigations-Icons, Icons der offenen Projekte mit Statuspunkt (`RailProjects`), Update-Icon, Claude-Zeichen mit Prozent.
- **Projekt: genau eine Leiste (`WorkspaceHeader.tsx`)** mit Haarlinie darunter (`Bar rule`; ohne Linie fand der Besitzer den Übergang zum Chat schlecht). Reihenfolge Projekt, Werkzeuge, Session, dann rechts Profil, „⋯“, „Neu“, auf macOS/Linux danach Layout-Schalter, Remote und App-Knöpfe. Die Werkzeuge stehen vor der Session, damit sie beim Wechsel nicht springen (die Session gibt es nur im Chat). Stern, Tags, Projekt-Einstellungen und Tagesbericht stecken im Menü des Projektnamens (auch Rechtsklick).
- **Werkzeuge nur als Icons** (`TabBar labels={false}`, Name im Tooltip): mit Beschriftung war die Leiste dem Besitzer zu voll.
- **Session in der Leiste**: `SessionBar.tsx` rendert per Portal in zwei Slots der Leiste (`bar-slots.tsx`: `BarSlotsProvider` um Leiste und Chat, `BarSlot`, `InBarSlot`). Nur im Chat-Fenster (`detached`) ist sie eine eigene `Bar`. „⋯“ enthält Chat-Ansichten, Fenster, Prozess beenden, Zusammenfassung (`SummaryDialog`; kein festes Symbol in der Leiste), Archiv, Löschen.
- **Status und Hinweise der Session** („1 im Hintergrund“, „Nur planen“, Bypass, Auth, cwd, Archiv) sind `BarNote` (Text mit farbigem Icon wie der Status), keine Badges: eine Pill neben den 36-px-Elementen passte nicht.
- **Geteilte Ansicht**: jeder Bereich ist eine gerahmte Karte (`rounded-xl border`, 8 px Abstand) mit derselben einen Leiste (ohne Werkzeuge), darüber `SplitControlBar`.
- **Startseite (`HomeView.tsx`)**: oben vier Kennzahl-Kacheln (`Glance`), darunter zwei Spalten: links „Läuft gerade“ und „Zuletzt bearbeitet“, rechts Schnellstart als Karte mit Zeilen. Projekte listet sie bewusst nicht (eigene Seite, Test in `HomeView.test.tsx`).

## Trennlinien enden vor den Rändern
Ausdrückliche Vorgabe: keine Striche von Rand zu Rand („altbacken“). Immer eine Haarlinie mit 1 rem Abstand zu beiden Seiten (`--rule-inset` verschiebt die Enden):
- `rule-b`, `rule-t`, `rule-r` (Pseudo-Element; nicht auf absoluten oder sticky Elementen).
- `line-b`, `line-t` (Hintergrund statt Pseudo-Element): für scrollende Elemente, Tabellenzeilen und Kopf- oder Fußzeilen von Karten, Menüs und Dialogen. Ein Kind, das den Rand mit eigenem Hintergrund überdeckt, verdeckt die Linie.
- **`divide-y` ist global umgestellt** (Regel am Ende von `styles.css`): Zeilen in Listen, Karten und Tabellen bekommen die eingerückte Linie automatisch. Kein `border-b border-border` oder `border-t border-border` für Trenner neu einführen.
- Flächen nebeneinander (Bereiche der geteilten Ansicht) trennt Abstand mit Rahmen, keine Linie.

## Nichts in der Leiste darf abgeschnitten werden
Ausdrückliche Vorgabe. Kein `overflow-hidden` um Status oder Hinweise. Bei wenig Platz (Container-Abfragen) weicht der Text, das Element bleibt:
- unter `@5xl`: Hinweise nur als Icon (Text im Tooltip); unter `@4xl`: Profil nur als Icon;
- unter `@3xl`: Statuswort weg (Punkt bleibt), „Neu“ nur als Plus, Projektname weg (Icon bleibt), und die Werkzeug-Schale wird zu einem Chip mit dem offenen Werkzeug und Menü der übrigen;
- der Titel in der Session-Auswahl kürzt sich (`truncate`, höchstens `max-w-60`).
- **Der `@container` der Projektleiste ist ein inneres `div`, nicht die `Bar`**: Layout-Schalter, Remote und `AppButtons` stehen danach, außerhalb der Messung. Unter Windows wandern sie in die Titelleiste, auf macOS/Linux bleiben sie in der Leiste. Als die `Bar` selbst der Container war, rechneten die Stufen auf dem Mac mit rund 250 px, die gar nicht frei waren: Session-Auswahl und Status schoben sich über die Knöpfe (Meldung des Besitzers vom MacBook, 2026-12-16). Neue Elemente, die nur ohne Titelleiste in der Leiste stehen, gehören ebenfalls hinter das innere `div`.
Der schmalste Bereich der geteilten Ansicht ist 560 px (`MIN_PANE_WIDTH`): dort muss alles passen.

## Maße (nicht abweichen)
- Alles in einer `Bar` (`components/ui/bar.tsx`, 52 px hoch) ist **36 px hoch, 13 px Schrift**: Werkzeug-Schale, Session-Auswahl und Profil (`BAR_CHIP`), „Neu“. Der Besitzer hat ausdrücklich bemängelt, dass Profil-Badge kleiner und Reiter-Schale größer waren.
- **Ecken der Bedienelemente 8 px** (`--radius-md`): Buttons, Felder, Selects, Chips, Reiter-Schalen, Navigationszeilen. Kleine Buttons (`sm`, `icon-sm`) und Reiter in der Schale 6 px. `Button` ist keine Pill mehr; Pills sind nur noch Badges und Status-Chips außerhalb der Leiste.
- `TabBar` (`components/ui/tabs.tsx`) gibt es nur noch als Schale: `lg` 36 px, `md` 34 px; `fit` (nur Icons bei wenig Platz), `labels={false}` (immer nur Icons), `iconOnly` je Reiter.
- Auswahl: Navigation neutral (`ACTIVE_NAV`, in der Seitenleiste als gleitende Markierung `NavIndicator`), Reiter und offene Session getönt (`ACTIVE_TINT`). Orange gefüllt nur Primäraktionen.
- Seiten (`Page.tsx`): Inhalt in zentrierter Spalte, höchstens 1500 px. Projekt-Werkzeuge: `px-6 pb-6 pt-3`, lange Erklärungen hinter `InfoTip` an der Abschnittsüberschrift (Agenten-Reiter).

## Einblenden (Wunsch: alles animiert, auch Seitenwechsel)
- Seiten-, Reiter- und Session-Wechsel: `animate-view-in` (240 ms, 6 px von unten).
- **`stagger`** (Klasse in `styles.css`) auf dem Elternteil: Kinder kommen nacheinander. Gesetzt in `Page` (Abschnitte), `EmptyState`, `SettingsLayout`, Startseite, Projekt-Raster, Session-Tabelle (`tbody`), Tagesbericht, MCP- und Skill-Listen, Agenten-Raster. Neue Seiten und Listen bekommen sie auch. Nicht auf virtuellen Listen (Zeilen entstehen beim Scrollen) und nicht auf dem Chat.
- `lift` für klickbare Kacheln. Seitenleiste gleitet in der Breite; rechtes Panel geht mit `animate-panel-out` (`useExitPresence` in `lib/timing-hooks.ts`); unteres Panel faltet per `.collapsible` mit `inert`, behält innen seine Höhe (Terminals werden beim Auf- und Zuklappen nicht neu vermessen).

## Töne der Oberfläche
Einstellung `uiSounds`, **Standard an** (Wunsch des Besitzers): leise Klicks bei Ansicht-, Reiter- und Session-Wechsel, Panels, Palette, Senden. `lib/ui-sounds.ts` hängt per `useUi.subscribe` am Zustand, nicht an Knöpfen; `playUiSound` in `lib/sounds.ts`. Wie jede Einstellung auch in Palette (`TOGGLES`) und Telefon (`forge_settings`, `ui_sounds`).

## Stolperfallen
- Scrollbar neben „Claude arbeitet“: Das drehende Claude-Zeichen ragt je nach Winkel über seine Zeile. `WorkingIndicator` scrollt deshalb nie als Ganzes (nur die aufgeklappte Subagenten-Liste), und `WorkingLine` schneidet das Zeichen in einer festen Box ab (`overflow-clip`). Kein `overflow-y-auto` um drehende Elemente.
- `lib/presence.ts` gibt es schon (Anwesenheit des Fensters, `startPresenceReporting`): nicht für UI-Helfer überschreiben.
- Ein `InfoTip` braucht in Tests einen `TooltipProvider` um die Komponente.
- Release-Lauf: Jeder Push auf `dev` bricht den laufenden Lauf ab (`concurrency`, `cancel-in-progress`). Wer das Ergebnis der macOS-Jobs braucht, pusht erst nach deren Ende. Beide macOS-Jobs laufen auf `macos-latest` und warten oft 10 Minuten und länger auf einen Runner; „The job was not acquired by Runner of type hosted“ ist ein Engpass bei GitHub, kein Baufehler: nur diesen Job neu starten (`gh run rerun <id> --failed`).
- Vorschau im Browser: Vite-Brücke `apps/desktop/node_modules/.cache/forge-preview/vite.config.mjs`, Start mit `pnpm exec vite --config node_modules/.cache/forge-preview/vite.config.mjs` in `apps/desktop`, Adresse `http://127.0.0.1:1430/preview.html` (auch `/` leitet dorthin), beendet ihren Sidecar beim Schließen. Sie gibt sich als Tauri aus, zeigt unter Windows also die eigene Titelleiste. **`/preview.html?mac`** setzt `navigator.platform` auf `MacIntel`: dann gilt das macOS-Layout (keine Titelleiste, `isMac`), so lässt sich die Mac-Ansicht unter Windows prüfen. Die Konfiguration lädt Vite nicht selbst neu: Prozess samt Kindern beenden (`taskkill /T`, ein `TaskStop` auf pnpm lässt Vite weiterlaufen) und neu starten. Nach Änderungen an Protokoll oder Sidecar: `pnpm --filter @forge/sidecar build`, dann Brücke neu starten. Der `tauri dev`-Server von FORGE (Port 1420) zeigt im Browser nur „läuft nur als Desktop-App“.
- Gruppen im Baum „Geöffnet“ nicht mit `Collapse` animieren: verborgene Zeilen blieben sonst in der Pfeiltasten-Reihenfolge (`OpenSessions.test.tsx`).
