---
title: "Design nach Claude-Karte: Schriftskala, IconTile, Meter, Reiter, cn() und tailwind-merge"
summary: "Schriftgrößen, Gewichte und Bausteine der Desktop-App nach der Claude-Karte sowie die cn()-Falle mit eigenen Größen; vor jeder neuen Oberfläche lesen oder wenn eine Schriftgröße nicht greift."
tags: ["ui","konvention","stolperfalle","tailwind","css"]
updated: "2026-12-26T18:38:02.477Z"
---

# Design nach Claude-Karte: Schriftskala, IconTile, Meter, Reiter, cn() und tailwind-merge

## Anlass
Wunsch des Besitzers (2026-12-14): Typografie und Design der ganzen App sollen einheitlich sein und der Claude-/Nutzungskarte unten links in der Seitenleiste entsprechen (`UsageCard`, eingebunden in `components/layout/Sidebar.tsx`). Nachgeschoben: Die große Prozentzahl war mit 22px zu groß („nichts anderes ist so groß“), seitdem sind große Zahlen 17px. In der Karte steht „Woche“ (`seven_day`) immer oben groß, die Modellfenster darunter (`primaryWindow`).

## Skala (Tokens in `apps/desktop/src/styles.css`, Kommentar dort)
- `text-display` 22px: nur Seitentitel (`Page`). semibold, `tracking-tight`.
- `text-title` 17px: Dialogtitel, Projektname im Projektkopf, Überschriften und **große Zahlen** (Prozent in Karte und `Meter`, Kacheln im Tagesbericht, KPIs), semibold `tracking-tight`, Zahlen `tabular-nums`.
- `text-ui` 14px: Titel von Karten ("Claude Code"), Hauptnavigation, Reiter.
- `text-body` 13px: Fließtext, Listenzeilen und ihre Titel, Zeilen in den Einstellungen (normal, nicht fett).
- `text-small` 12px: Beschriftungen und Nebenzeilen, `text-muted`, normales Gewicht (auch Beschreibung in `EmptyState`).
- `text-caption` 11px: Metazeilen (`text-subtle`), Badges, Abschnittsüberschriften.
- `text-2xs` 10px: nur Zähler und Tasten.
- Entfernt: `text-3xs`, `caption-lg`, `small-lg`, `body-lg`, `title-sm`, `title-lg`, Tailwind `text-xs/sm/lg`, feste `text-[Npx]`. Nicht wieder einführen.

## Gewichte
- Normal für Text und Beschriftungen (auch Zeilentitel in Einstellungen, `Row` in `settings/layout.tsx`); `font-semibold` für Titel von Karten/Abschnitten, Namen, Zahlen; kein `font-bold`.
- `font-medium` nur auf Bedienelementen (Button, Navigation, Reiter, Badges/Chips), Tooltip-Kopf, Tabellenköpfen, Hervorhebung im Satz.
- Abschnittsüberschriften immer `text-caption font-semibold uppercase tracking-[0.08em] text-subtle` (`SectionTitle`).

## Bausteine (nicht nachbauen)
- `IconTile` (`components/ui/misc.tsx`): Icon auf abgerundetem Quadrat `bg-surface-3`, Größen sm 28 / md 36 / lg 48. Für Kopf-Icons von Karten, Listenzeilen, `EmptyState` (lg, Icon dort fest 24px).
- `components/ui/meter.tsx`: `Meter`, `SegmentedBar` (24 Segmente, Spur `bg-fg/[0.08]`), `ThinBar`, `Figure` (Zahl plus kleines „%“), `toneText`/`toneFill`/`usageTone`. Die Seitenleistenkarte nutzt dieselben Bausteine. „x % genutzt“ steht nur als `title` der Zahl (Tests: `findByTitle`).
- Fortschrittsbalken haben die Spur `bg-fg/[0.08]`, nicht `bg-surface-3`.
- Kacheln/Karten mit Zahl: `rounded-xl border border-border bg-surface p-4 shadow-sm`, Beschriftung `text-small text-muted`, Zahl `text-title`, Meta `text-caption text-subtle`.
- Status einer Session in Listen: `SessionStatusText` (Punkt plus Wort in der Metazeile), nicht `SessionStatusBadge` vor dem Titel (Titel sollen bündig beginnen).

## Projektkopf und Werkzeugleiste (Wunsch 2026-12-14, nach Entwurf des Besitzers)
- Keine durchgehenden Trennlinien (`border-b`) zwischen Projektkopf, Reiterzeile und Session-Leiste („oldschool Streifen“).
- Hauptreiter des Projekts: `TabBar boxed` (`components/ui/tabs.tsx`): Reiter in einer runden Schale (`rounded-2xl border bg-surface-2/50 p-1`), aktiver Reiter `bg-accent-soft ring-accent/40` mit orangem Icon. Bewusste Ausnahme von „Auswahl neutral“. Das Seitenpanel rechts nutzt der Besitzer kaum: dort nichts umbauen.
- Session-Leiste: Ansichtsumschalter als Pill-Gruppe, „Neu“ als `outline`-Button, Session-Titel halbfett. Projektkopf `h-14`, Projekticon 32px.

## Sonstiges vom 2026-12-14
- Startseite: „Schnellstart“-Kacheln oben, „Gerade läuft nichts“ nur als schmale Zeile, „Zuletzt bearbeitet“ zeigt 8.
- Composer: Platzhalter nur „Nachricht an Claude“, Kürzel (/, #, @, Dateien) erscheinen per `peer-focus` in der leeren zweiten Zeile.
- `Dialog`: `onOpenAutoFocus` fokussiert den Dialog selbst statt des X (sonst Fokusring ohne Tastatur); `autoFocus` in Feldern wirkt weiter.
- Sync-Symbol (`SyncButton`): kein Blau (`graph-blue`), beim Sync Icon `text-fg` und Punkt orange; die Drehung läuft per `useSpin` bis zum Ende der Umdrehung aus (auch `animationend` wegen reduced motion). Punkt ohne Ring.

## Stolperfalle: cn() und tailwind-merge
tailwind-merge kennt nur T-Shirt-Größen. Ohne Konfiguration (`cn` war nur `twMerge(clsx(...))`) hielt es die eigenen Größen aus `@theme` in `src/styles.css` (`text-caption`, `text-small`, `text-body`, `text-ui`, `text-title`, `text-display`) für Textfarben und warf die Größe weg, sobald im selben `cn()` eine Farbe wie `text-fg` oder `text-muted` folgte: `cn("text-ui", "text-fg")` ließ nur `text-fg` übrig, die Schrift fiel auf die geerbte Größe zurück (body: 13px).

**Seit 2026-12-14** nutzt `cn` in `apps/desktop/src/lib/utils.ts` `extendTailwindMerge` mit `theme.text` = diese Namen (Test in `lib/utils.test.ts`). **Neue Größen-Token dort mit eintragen.** Gleiches Problem bei eigenen `shadow-*`-Namen.

### Vorgeschichte (Stand 2026-10-13, vor der Konfiguration)
- Aufgefallen am 2026-10-13: Die ultrathink-Kopie hinter dem Composer-Textfeld hatte 14px, das Feld nach `cn(..., "text-fg")` nur noch 13px, der Cursor stand vor dem „k“. Damals behoben, indem die Klassen des Textfelds nicht durch `cn` laufen (Kommentar in `Composer.tsx`).
- Nachgestellt mit der echten Composer-Komponente in headless Chrome (Tauri-Stub `window.__TAURI_INTERNALS__`, CDP-Tastendruck). Das Chrome-Profil gehört dabei nicht in den Projektordner, sonst lädt Vite die Seite neu.
- Laut Prüfskript fehlte damals die gewollte Größe auch an diesen Stellen: `OpenSessions.tsx` (Zeilen ~227, ~280), `Sidebar.tsx` (~56, ~67), `ui/dropdown.tsx` (~27), `FileTree.tsx` (~125), `RemoteControl.tsx` (~36), `ToolCard.tsx` (~275, ~319), `github/DeviceCode.tsx` (~17), `ChatItemView.tsx` (Hinweiszeile `cn("text-body", NOTICE_TONE[…])`).

## Vorschau ohne Tauri
Siehe Eintrag UI-Design („Desktop-UI ohne Tauri ansehen“). `pnpm dev` im Repo startet Tauri mit `%APPDATA%\forge`, also denselben Daten wie die installierte FORGE: für Vorschauen die Brücke mit Demodaten nehmen.
