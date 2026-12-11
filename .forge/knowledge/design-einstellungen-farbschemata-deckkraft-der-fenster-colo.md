---
title: "Design-Einstellungen: Farbschemata, Transparenz (Acrylic), Farbwähler (colorScheme, schemeTokens, transparency)"
summary: "Wie Farbschemata, Transparenz-Stufen (Acrylic hinter dem Fenster, durchscheinende Seitenleiste und Hauptfläche) und der eigene Farbwähler gebaut sind und welche Stolperfallen es bei Farben, Buttons, Radix-Versionen, transparenten Fenstern und dem Test im echten Fenster gibt."
tags: ["ui","einstellungen","tauri","windows","sync","telefon","stolperfalle"]
updated: "2026-12-11T13:37:37.192Z"
---

# Design-Einstellungen: Farbschemata, Transparenz, Farbwähler

Gebaut 2026-11-14/15 auf Wunsch des Besitzers: Voreinstellungen (FORGE, Gruvbox, Vampire, Nord, Tokyo Night, Catppuccin, Solarized, Everforest, Rosé Pine), eigene Schemata, Transparenz des Fensterhintergrunds, Reiter „Design“ in den Einstellungen, Hinweis nach dem Update, Schritt im Einrichtungsassistenten, Abgleich über GitHub.

## Entscheidungen des Besitzers
- **Das Logo bleibt, wie es ist.** Eine Einfärbung nach Akzentfarbe war gebaut und wurde zurückgenommen: „die Farben sollen sich nur auf die Anwendung und nicht aufs Logo anwenden“. Nicht wieder einbauen.
- **FORGE-Karten im Chat** („Im Projektwissen gelesen …“, `forge-highlight.tsx`, Ton `accent`) sind in der Akzentfarbe (`border-accent/40 bg-accent-soft`).
- **Schemata dunkel wie FORGE.** Mit den Original-Hintergründen der Paletten fand der Besitzer die Schemata „blass und mit zu wenig Kontrast“. Die Voreinstellungen behalten Farbton, Text, Akzent und Signalfarben ihrer Palette, die Hintergründe liegen auf der Helligkeit von FORGE (Backdrop um `#0b…`, Hauptfläche um `#13…`, Flächen um `#19…`). Neue Voreinstellungen genauso anlegen.
- **Transparenz: Blur hinter dem Fenster, Text deckend.** Erst gab es einen Regler für die Deckkraft des ganzen Fensters (Layered Window, auch Text wurde durchscheinend): abgelehnt, nicht wieder einbauen. Stufen Aus, Leicht, Mittel, Stark, **Standard Leicht**.
- **2026-12-11: Seitenleiste und Chat genauso durchscheinend wie der Rest.** Vorher blieb die Hauptfläche immer deckend und die Seitenleiste erst ab Mittel durchscheinend; der Besitzer fand es „komisch, dass das Chatfenster 100 % ist“. Jetzt sind alle schwebenden Flächen der Shell durchscheinend, Karten, Menüs und der Composer bleiben deckend.
- **Farbwähler im FORGE-Stil**, nicht der des Systems (`<input type="color">` wurde abgelehnt).

## Aufbau
- `packages/protocol/src/design.ts`: `SchemeColors` (sieben Farben: bg, surface, fg, accent, success, warning, danger), `CustomScheme` (id `custom-<zufall>`), `SCHEME_PRESETS`, `colorSchemes()`, `activeColorScheme()`, `Transparency` (`off`, `light`, `medium`, `strong`).
- Einstellungen (alle synchronisiert, keine in `LOCAL_SETTINGS`): `colorScheme`, `customSchemes`, `transparency` (Standard `light`), `designAsked`. Test „design goes along“ in `sync.test.ts`.
- `apps/desktop/src/lib/design.ts`: `schemeTokens()` mischt aus den sieben Farben alle CSS-Tokens und setzt sie als Inline-Variablen auf `<html>`. **Das Schema FORGE setzt nichts**, dort gilt allein `styles.css`. `useDesignSync()` läuft im Hauptfenster und in Chat-Fenstern. `previewScheme()` zeigt ein Schema ohne Speichern. Schema und Stufe liegen in `localStorage` (`forge.design`, `forge.transparency`) und werden in `main.tsx` vor dem ersten Rendern gemalt.
- Helle eigene Schemata: `data-tone="light"` auf `<html>` schaltet Code-Farben und den Schleier hinter Dialogen um. Ein helles Schema ist nicht durchgeprüft.
- Offene Terminals bekommen neue Farben über das Fenster-Ereignis `forge:design` (`terminal-registry.ts`).
- Oberfläche: `components/settings/SchemePicker.tsx`, `DesignSettings.tsx` (Rechtsklick auf eine Karte: Anwenden, Bearbeiten, Kopie, Löschen), `components/ui/color-picker.tsx`, `components/setup/DesignPrompt.tsx`, Schritt 5 in `SetupWizard.tsx`.
- Hinweis nach dem Update: `DesignPrompt` kommt, wenn `setupDone`, `syncAsked`, `usageStatsAsked` gesetzt sind und `designAsked` nicht.
- Palette: „Farbschema: <Name>“, „Eigenes Farbschema anlegen“ (`ui.designRequest = "new"`), „Transparenz des Fensterhintergrunds: <Stufe>“. Telefon: `forge_settings` mit `color_scheme` und `window_transparency`.

## Transparenz (Technik)
- **Fenster:** unter Windows sind Haupt- und Chat-Fenster transparent angelegt (`apps/desktop/src-tauri/tauri.windows.conf.json`, `transparent: true`). Die Datei ersetzt das ganze Array `app.windows` der Basis-Konfiguration (JSON Merge Patch): **Änderungen an den Fenstern in `tauri.conf.json` dort nachziehen.** macOS und Linux bleiben deckend.
- **Blur:** `src-tauri/src/transparency.rs`: `set_window_transparency` schaltet Acrylic über `set_effects`, `transparency_supported` meldet Windows 11 22H2 oder neuer (Build 22621). Darunter bleibt alles deckend und die Oberfläche bietet die Einstellung nicht an (`useTransparencySupported`).
- **Start:** `transparency::prepare` schaltet auf unterstützten Systemen den Blur sofort ein; die Seite schaltet ihn aus, wenn die Einstellung „Aus“ ist. Ohne Blur (Windows 10) bekommt das Fenster eine feste Hintergrundfarbe.
- **Was durchscheint, entscheidet CSS:** `paint()` setzt je Stufe (`TRANSPARENCY_LOOK`: `backdrop`, `panel`) `--color-backdrop` (0,8 / 0,55 / 0,3) sowie `--color-shell-side` und `--color-shell-main` (0,85 / 0,7 / 0,5) mit Alpha. Die Tokens `--color-bg` und `--color-sidebar` selbst bleiben deckend.
- **Wer die Shell-Farben trägt:** `bg-shell-main` an `<main>` in `App.tsx` und `ChatWindowView.tsx`, `bg-shell-side` an der `Sidebar` und den rechten Seitenpanels in `WorkspaceView.tsx`. **Innerhalb der Hauptfläche keine flächigen `bg-bg` setzen:** das wäre ein deckender Fleck auf der durchscheinenden Fläche (darum haben die Bereiche in `SplitView`, `FilePreview` und das angedockte `OutputPanel` keinen eigenen Hintergrund). `SplitView` zeichnet die Linien zwischen Bereichen per `outline outline-border` in den `gap-px`, nicht mehr mit `bg-border` am Raster (das schiene sonst durch). Kleine Abdecker wie `HoverTime` und Code-Blöcke dürfen `bg-bg` behalten.
- Der Blur von Windows ist stark und dunkel getönt; Windows zeigt den Effekt nur am aktiven Fenster.

## Titelleiste (Wünsche des Besitzers)
- Die Marken der Fensterknöpfe sind eigene 10px-SVGs (`Glyph` in `TitleBar.tsx`) mit 1px-Linien auf Pixelmitten (Lucide wirkte unscharf).
- Zwischen den Knöpfen der App und den drei Fensterknöpfen steht ein Trennstrich.
- Das Remote-Control-Icon liegt per `InTitleBar` in der Titelleiste (`RemoteControlButton compact`). Ohne Titelleiste (macOS, Linux) bleibt es mit Beschriftung im Projektkopf.

## Stolperfallen
- **Radix-Pakete müssen dieselbe `@radix-ui/react-dismissable-layer` nutzen.** Eine zweite Version (durch `@radix-ui/react-popover` neuester Stand) ließ Klicks im Popover an den Dialog darunter gehen, Escape schloss den Dialog. Popover ist fest auf `1.2.0`. Bei Updates alle Radix-Pakete zusammen anheben und in `pnpm-lock.yaml` prüfen, dass es `react-dismissable-layer` nur einmal gibt; danach Vite mit `--force` neu starten.
- **tailwind-merge hält eigene Schriftgrößen (`text-body`, `text-caption` …) für Farben.** In `cn("text-accent-fg … text-body")` fällt die Farbe weg. Darum `text-accent-fg!` in `button.tsx`.
- Text auf Akzent: Weiß ab Kontrast 2,75, sonst ein dunkler Ton des Akzents. Neue feste Farben (`text-white` auf `bg-accent`) brechen bei hellen Akzenten: immer `text-accent-fg`.
- Lange Listen in den Einstellungen zeigen drei Einträge und den Rest auf Klick: `useShown()` in `components/settings/show-more.tsx`.

## Prüfen
- Oberfläche: Browser-Brücke aus dem Eintrag zur Formensprache (Port 1430). Eigenes Headless-Chrome per CDP (`apps/desktop/node_modules/.cache/forge-preview/design/cdp.mjs`). Der Sidecar der Brücke nutzt die echte `gh`-Anmeldung: Sync-Schalter im Assistenten ausschalten, bevor man weiterklickt.
- Transparenz nur im echten Fenster: `pnpm tauri dev` in `apps/desktop` mit `FORGE_DATA_DIR`, `WEBVIEW2_USER_DATA_FOLDER` und `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9334`, dann `tauri-eval.mjs`. `design/backdrop.ps1` liest den Zustand ohne Bildschirmfoto (`DWMWA_SYSTEMBACKDROP_TYPE`: 1 aus, 3 Acrylic).
- **Keine Bildschirmfotos vom Desktop des Besitzers.** `design/stage.ps1` nur, wenn es sein muss (stiehlt den Fokus, zeigte einmal den Explorer des Besitzers). Fenster über `EnumWindows` und den Titel suchen, nicht `MainWindowHandle`.
- Tests: `components/setup/DesignPrompt.test.tsx` (Hinweis, Editor, Löschen, Tokens inkl. `--color-shell-main`, Stufen), `palette-actions.test.tsx`, `SetupWizard.test.tsx`, `phone-call.test.ts`.
