---
title: "Shell-Redesign: eine Leiste im Projekt, Navigation, Maße, Einblenden (Bar, BAR_CHIP, TabBar hug, stagger, uiSounds)"
summary: "Aufbau der Desktop-Oberfläche seit dem Redesign vom 2026-12-14: was wo liegt, welche Höhen und Ecken Bedienelemente haben, wie Inhalte einblenden und welche Bausteine dafür da sind. Vor jeder Änderung an Shell, Projektkopf, Seitenleiste, Reitern oder neuen Seiten lesen."
tags: ["ui","konvention","stolperfalle","einstellungen","preview"]
updated: "2026-12-14T15:12:21.641Z"
---

# Shell-Redesign vom 2026-12-14

Auftrag des Besitzers: komplettes Redesign, weil Designs durchmischt waren (über dem Chat lagen Titelleiste, Projektkopf, Reiter-Schale und Session-Leiste in vier Stilen). Einzige Vorgabe: der Chat bzw. Hauptbereich bleibt groß. Er hat ein Beispielbild geliefert (Hamburger links, eine Leiste mit Projekt, Reitern, Session, „Neu“). Der Chat selbst bleibt im Shell-Stil von Claude Code.

Dieser Eintrag ersetzt in den älteren Einträgen „Design nach der Claude-Karte“ und „UI-Design: Formensprache“: Hauptnavigation als orange Pills, `Button` als Pill, `rounded-md` 10 px, Projektkopf `h-14` plus Reiterzeile plus Session-Leiste, „Suchfeld und Herz bleiben in der Seitenleiste“, Schnellstart-Kacheln oben auf der Startseite. Schriftskala, Farben, Schatten und die Claude-Karte gelten weiter.

## Was wo liegt
- **Titelleiste (nur Windows, `TitleBar.tsx`)**: links Hamburger (`SidebarToggle`, Icon `Menu`, ausdrücklich so gewünscht) und Logo, in der Mitte die Suche (`SearchField compact`), rechts Layout-Schalter des Projekts (Slot `InTitleBar`), Sync, Telefon, Pin, Herz (`SupportButton bare`), Fensterknöpfe. Ohne eigene Titelleiste (macOS, Linux) sitzen Logo, Schalter, Suche und Herz oben in der Seitenleiste.
- **Seitenleiste (`Sidebar.tsx`)**: 248 px, einklappbar auf eine Schiene von 56 px (`sidebarCollapsed`, `toggleSidebar` in `stores/ui.ts`, gespeichert in `forge.ui`; Strg+B, Palette-Aktion `sidebar`, macOS-Menü, Rechtsklick). Breiten als `SIDEBAR_WIDTH`/`SIDEBAR_RAIL_WIDTH` im Store, `useNarrow` rechnet damit. Schiene: Navigations-Icons, Icons der offenen Projekte mit Statuspunkt (`RailProjects`), Update-Icon, Claude-Zeichen mit Prozent.
- **Projekt: genau eine Leiste (`WorkspaceHeader.tsx`)**. Reihenfolge Projekt, Werkzeuge (Reiter), Session, dann rechts Profil, „⋯“, „Neu“. Die Reiter stehen vor der Session, damit sie beim Reiterwechsel nicht springen (die Session gibt es nur im Chat). Stern, Tags, Projekt-Einstellungen und Tagesbericht stecken im Menü des Projektnamens (auch Rechtsklick).
- **Session in der Leiste**: `SessionBar.tsx` rendert per Portal in zwei Slots der Leiste (`bar-slots.tsx`: `BarSlotsProvider` um Leiste und Chat, `BarSlot`, `InBarSlot`). Nur im Chat-Fenster (`detached`) ist sie eine eigene `Bar`. „⋯“ enthält Chat-Ansichten, Fenster, Prozess beenden, Zusammenfassung (`SummaryDialog`; der Besitzer wollte das Symbol nicht fest in der Leiste), Archiv, Löschen.
- **Geteilte Ansicht**: jeder Bereich hat dieselbe eine Leiste (ohne Reiter), darüber `SplitControlBar`.
- **Startseite (`HomeView.tsx`)**: oben vier Kennzahl-Kacheln (`Glance`), darunter zwei Spalten: links „Läuft gerade“ und „Zuletzt bearbeitet“, rechts Schnellstart als Karte mit Zeilen. Projekte listet sie bewusst nicht (eigene Seite, Test in `HomeView.test.tsx`).

## Maße (nicht abweichen)
- Alles in einer `Bar` (`components/ui/bar.tsx`, 52 px hoch) ist **36 px hoch, 13 px Schrift**: Reiter-Schale, Session-Auswahl und Profil (`BAR_CHIP`), „Neu“. Der Besitzer hat ausdrücklich bemängelt, dass Profil-Badge kleiner und Reiter-Schale größer waren.
- **Ecken der Bedienelemente 8 px** (`--radius-md`): Buttons, Felder, Selects, Chips, Reiter-Schalen, Navigationszeilen. Kleine Buttons (`sm`, `icon-sm`) und Reiter in der Schale 6 px. `Button` ist keine Pill mehr; Pills sind nur noch Badges und Status-Chips.
- `TabBar` (`components/ui/tabs.tsx`) gibt es nur noch als Schale: `lg` 36 px, `md` 34 px. `fit="hug"`: Schale so breit wie ihre Reiter, gemessen wird der Raum darum (`data-tab-room`); `trailing` und `reserve` halten Platz für die Session frei; `iconOnly` für das Zahnrad.
- Unterleisten in Panels: `SubBar` bzw. `h-10` mit `rule-b`.
- Auswahl: Navigation neutral (`ACTIVE_NAV`, in der Seitenleiste als gleitende Markierung `NavIndicator`), Reiter und offene Session getönt (`ACTIVE_TINT`). Orange gefüllt nur Primäraktionen.
- Was bei wenig Platz weicht (Container-Abfragen an der `Bar`): erst Beschriftung der Reiter, dann Ansichtsumschalter (`@[96rem]`), Profil-Text (`@4xl`), Projektname (`@3xl`). „Neu“ und „⋯“ bleiben immer.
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
- Die Vite-Brücke für die Vorschau liefert seit 2026-12-14 auch unter `/` die Vorschau (Weiterleitung auf `/preview.html`) und beendet ihren Sidecar beim Schließen. Die Konfiguration unter `node_modules/.cache` lädt Vite nicht selbst neu: Prozesse beenden und neu starten. Nach Änderungen an Protokoll oder Sidecar: `pnpm --filter @forge/sidecar build`, dann Brücke neu starten.
- Gruppen im Baum „Geöffnet“ nicht mit `Collapse` animieren: verborgene Zeilen blieben sonst in der Pfeiltasten-Reihenfolge (`OpenSessions.test.tsx`).
