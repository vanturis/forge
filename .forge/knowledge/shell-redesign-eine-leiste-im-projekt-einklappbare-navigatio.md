---
title: "Shell-Redesign: Projektleiste, Startseite, Eingabeleiste, Maße, Linien (Bar, PendingRequests, ModelMenu)"
summary: "Aufbau der Desktop-Oberfläche seit 2026-12-14, entrümpelt am 2026-12-22: was wo liegt, welche Höhen, Ecken und Trennlinien gelten, welche Bausteine es gibt. Vor jeder Änderung an Shell, Startseite, Eingabeleiste, Seitenleiste oder Einstellungen lesen."
tags: ["ui","konvention","stolperfalle","einstellungen","preview"]
updated: "2026-12-22T09:22:06.369Z"
---

Auftrag des Besitzers: ein einheitliches Design, der Chat bzw. Hauptbereich bleibt groß. Der Chat selbst bleibt im Shell-Stil von Claude Code. Dieser Eintrag geht älteren UI-Einträgen vor; Schriftskala, Farben, Schatten und die Claude-Karte gelten weiter.

## Entrümpelt am 2026-12-22 (Auftrag: übersichtlicher)
- **Eingabeleiste**: Modell, Effort und Fast Mode sind ein Knopf (`ModelMenu.tsx`, „Opus 5.6 · high“). Der Kontextbalken kommt erst ab 50 % (`CONTEXT_SHOWN_FROM`), die Tastenhinweise verschwinden nach 5 gesendeten Nachrichten (`showKeyHints`, localStorage). Das Schild „Temporär“ steht nur noch in der Projektleiste.
- **Offene Anfragen** (`PendingRequests.tsx`, RPC `sessions.pending`): oben auf der Startseite, mit denselben Karten wie im Chat. **Der Chat zeigt sie weiterhin** (ausdrücklicher Wunsch). Der Kartenzustand (`useCardState`) ist gemeinsam. Zahl am Eintrag „Start“ der Seitenleiste, in der Schiene ein Punkt.
- **Startseite nach Lage**: Anfragen, Laufendes, „Zuletzt bearbeitet“. Zahlen-Kacheln (`Glance`) nur, wenn etwas arbeitet oder wartet, nie mit 0; sie öffnen die Session-Liste gefiltert (`openSessions(status)`). „Gerade läuft nichts“ nur ohne jede Session. Projekte listet sie bewusst nicht.
- **Menü „Ansicht“** (`ViewMenu` in `WorkspaceHeader.tsx`) statt vier Symbolen: Werkzeugleiste, untere Leiste, rechte Seitenleiste, teilen.
- **Einstellungen**: Suchfeld (`SettingsSearch.tsx`); Schalter lassen sich in den Treffern umlegen. Suchwörter für Palette und Suche stehen gemeinsam in `components/settings/settings-index.ts`: neue Einstellungen dort eintragen. „Claude Code“ hat die Gruppen Verbrauch und Limits, Hintergrund, Verhalten.
- Vom Besitzer abgelehnt: eine Zusammenfassungszeile nach jedem Durchlauf.
- `DropdownMenu` kann Überschriften (`{ heading }`), Haken (`checked`) und Untermenüs (`items`).

## Was wo liegt
- **Titelleiste (nur Windows, `TitleBar.tsx`)**: links Hamburger (`SidebarToggle`, ausdrücklich gewünscht) und Logo, Mitte Suche, rechts Menü „Ansicht“ (Slot `InTitleBar`), Remote, Sync, Telefon, Pin, Herz, Fensterknöpfe. Ohne eigene Titelleiste (macOS, Linux) sitzen Logo, Schalter, Suche und Herz oben in der Seitenleiste, der Rest (`AppButtons`) rechts in der Projektleiste.
- **Seitenleiste (`Sidebar.tsx`)**: 248 px, einklappbar auf 56 px (`sidebarCollapsed`, Strg+B). `useNarrow` rechnet mit `SIDEBAR_WIDTH`/`SIDEBAR_RAIL_WIDTH`.
- **Projekt: genau eine Leiste (`WorkspaceHeader.tsx`)** mit Haarlinie (`Bar rule`). Reihenfolge Projekt, Werkzeuge, Session, dann Profil, „⋯“, „Neu“. Werkzeuge vor der Session, damit sie beim Wechsel nicht springen. Stern, Tags, Projekt-Einstellungen und Tagesbericht stecken im Menü des Projektnamens.
- **Werkzeuge nur als Icons**, Namen nur bei viel Platz: mit Beschriftung war die Leiste dem Besitzer zu voll.
- **Session in der Leiste**: `SessionBar.tsx` rendert per Portal in zwei Slots (`bar-slots.tsx`). Nur im Chat-Fenster (`detached`) eine eigene `Bar`.
- **Status und Hinweise der Session** sind `BarNote`, keine Badges.
- **Geteilte Ansicht**: jeder Bereich eine gerahmte Karte mit derselben Leiste (ohne Werkzeuge), darüber `SplitControlBar`.

## Trennlinien enden vor den Rändern
Ausdrückliche Vorgabe: keine Striche von Rand zu Rand. `rule-b`, `rule-t`, `rule-r` (Pseudo-Element; nicht auf absoluten oder sticky Elementen), `line-b`, `line-t` (Hintergrund; für scrollende Elemente, Tabellen, Kopf- und Fußzeilen). `divide-y` ist global umgestellt. Kein `border-b border-border` für Trenner. Keine farbigen Streifen am linken Rand von Karten.

## Nichts in der Leiste darf abgeschnitten werden
Kein `overflow-hidden` um Status oder Hinweise. Bei wenig Platz weicht der Text, das Element bleibt: unter `@5xl` Hinweise nur als Icon, unter `@4xl` Profil nur als Icon, unter `@3xl` Statuswort und Projektname weg, „Neu“ nur Plus, Werkzeuge als Chip mit Menü. **Der `@container` ist ein inneres `div`, nicht die `Bar`**: Layout-Menü, Remote und `AppButtons` stehen danach, sonst rechnen die Stufen auf dem Mac mit Platz, den es nicht gibt. Schmalster Bereich der geteilten Ansicht: 560 px (`MIN_PANE_WIDTH`).

## Maße (nicht abweichen)
- Alles in einer `Bar` (52 px) ist 36 px hoch, 13 px Schrift. Ecken der Bedienelemente 8 px, kleine Buttons und Reiter 6 px. Pills nur für Badges und Status-Chips außerhalb der Leiste.
- `TabBar`: `lg` 36 px, `md` 34 px; `labels={false}` nur Icons, `iconOnly` je Reiter.
- Auswahl: Navigation neutral (`ACTIVE_NAV`), Reiter und offene Session getönt (`ACTIVE_TINT`). Orange gefüllt nur Primäraktionen.
- Seiten (`Page.tsx`): zentrierte Spalte, höchstens 1500 px.

## Einblenden und Töne
Seiten-, Reiter- und Session-Wechsel `animate-view-in`; `stagger` auf dem Elternteil neuer Listen (nicht auf virtuellen Listen und dem Chat); `lift` für klickbare Kacheln; unteres Panel `.collapsible` mit `inert`. Töne (`uiSounds`, Standard an): `lib/ui-sounds.ts` hängt am Zustand, nicht an Knöpfen.

## Stolperfallen
- Kein `overflow-y-auto` um drehende Elemente (Claude-Zeichen in `WorkingIndicator`).
- `lib/presence.ts` ist die Anwesenheit des Fensters, nicht für UI-Helfer überschreiben. `InfoTip` braucht in Tests einen `TooltipProvider`.
- Gruppen im Baum „Geöffnet“ nicht mit `Collapse` animieren (Pfeiltasten-Reihenfolge).
- Jeder Push auf `dev` bricht den laufenden Release-Lauf ab. macOS-Jobs warten oft lange auf einen Runner; „The job was not acquired by Runner of type hosted“ ist kein Baufehler: `gh run rerun <id> --failed`.
- **Vorschau der ganzen App im Browser** mit eigenen Demodaten: in `apps/desktop` `pnpm exec vite --config node_modules/.cache/forge-preview/vite.config.mjs`, Adresse `http://127.0.0.1:1430/preview.html` (`?mac` für das macOS-Layout). Nach Änderungen am Protokoll oder Sidecar vorher `pnpm --filter @forge/sidecar build`. Nach einem Vite-Update bleibt die Seite beim ersten Aufruf rund 25 s weiß (Abhängigkeiten werden neu gebündelt). Beenden mit `taskkill /T` auf den Prozess am Port, `TaskStop` lässt Vite weiterlaufen. Echte Anfragen erzeugen: RPC-Zeilen per POST an `/bridge/send`, Antworten kommen über `/bridge/events`.
