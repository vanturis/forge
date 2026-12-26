---
title: "Design-Einstellungen: Farbschemata, Transparenz (Acrylic), Farbwähler (colorScheme, schemeTokens, transparency)"
summary: "Wie Farbschemata, Transparenz-Stufen (Acrylic hinter dem Fenster, auch ohne Fokus, Standard Mittel) und der eigene Farbwähler gebaut sind und welche Stolperfallen es bei Farben, Buttons, Radix-Versionen, transparenten Fenstern und dem Test im echten Fenster gibt."
tags: ["ui","einstellungen","tauri","windows","sync","telefon","stolperfalle"]
updated: "2026-12-26T18:45:01.229Z"
---

# Design-Einstellungen: Farbschemata, Transparenz, Farbwähler

## Entscheidungen des Besitzers
- **Das Logo bleibt, wie es ist.** Eine Einfärbung nach Akzentfarbe wurde zurückgenommen. Nicht wieder einbauen.
- **FORGE-Karten im Chat** (`forge-highlight.tsx`, Ton `accent`) sind in der Akzentfarbe.
- **Schemata dunkel wie FORGE.** Mit den Original-Hintergründen der Paletten fand er sie „blass und mit zu wenig Kontrast“. Die Voreinstellungen behalten Farbton, Text, Akzent und Signalfarben, die Hintergründe liegen auf der Helligkeit von FORGE (Backdrop um `#0b…`, Hauptfläche um `#13…`, Flächen um `#19…`).
- **Transparenz: Blur hinter dem Fenster, Text deckend.** Ein Regler für die Deckkraft des ganzen Fensters wurde abgelehnt. Stufen Aus, Leicht, Mittel, Stark. **Standard ist seit 2026-12-26 Mittel, nur für neue Installationen**: Eine Migration in `db.ts` schreibt bei bestehenden ohne eigene Wahl Leicht fest.
- **Transparent auch ohne Fokus**, wie im Windows Terminal (2026-12-26).
- **Seitenleiste und Chat genauso durchscheinend wie der Rest.** Karten, Menüs und der Composer bleiben deckend.
- **Farbwähler im FORGE-Stil**, nicht der des Systems.

## Aufbau
- `packages/protocol/src/design.ts`: `SchemeColors` (sieben Farben), `CustomScheme`, `SCHEME_PRESETS`, `colorSchemes()`, `activeColorScheme()`, `Transparency`.
- Einstellungen, alle synchronisiert: `colorScheme`, `customSchemes`, `transparency`, `designAsked`. Test „design goes along“ in `sync.test.ts`.
- `apps/desktop/src/lib/design.ts`: `schemeTokens()` mischt aus den sieben Farben alle CSS-Tokens und setzt sie auf `<html>`. **Das Schema FORGE setzt nichts**, dort gilt allein `styles.css`. `useDesignSync()` läuft im Hauptfenster und in Chat-Fenstern. Schema und Stufe liegen in `localStorage` (`forge.design`, `forge.transparency`) und werden in `main.tsx` vor dem ersten Rendern gemalt.
- Helle eigene Schemata: `data-tone="light"` auf `<html>`. Nicht durchgeprüft.
- Offene Terminals bekommen neue Farben über das Fenster-Ereignis `forge:design`.
- Oberfläche: `SchemePicker.tsx`, `DesignSettings.tsx`, `components/ui/color-picker.tsx`, `components/setup/DesignPrompt.tsx`, Schritt 5 in `SetupWizard.tsx`.
- `DesignPrompt` kommt, wenn `setupDone`, `syncAsked`, `usageStatsAsked` gesetzt sind und `designAsked` nicht.
- Palette und Telefon (`forge_settings` mit `color_scheme` und `window_transparency`) können alles. Der Standard steht auch in den Texten des Telefons (`phone-tools.ts`) und in den Docs der Website (`design.ts`).

## Transparenz (Technik)
- **Fenster:** unter Windows transparent angelegt (`tauri.windows.conf.json`). Die Datei ersetzt das ganze Array `app.windows`: **Änderungen an den Fenstern in `tauri.conf.json` dort nachziehen.** macOS und Linux bleiben deckend.
- **Blur:** `src-tauri/src/transparency.rs` schaltet Acrylic über `set_effects`; `transparency_supported` meldet Windows 11 22H2 oder neuer (Build 22621). Darunter bietet die Oberfläche die Einstellung nicht an.
- **Start:** `transparency::prepare` schaltet den Blur sofort ein; die Seite schaltet ihn aus, wenn „Aus“ gewählt ist.
- **Ohne Fokus** ersetzt Windows Acrylic durch ein flaches Grau. Maßgeblich ist der Zustand des Fensterrahmens (`WM_NCACTIVATE`), nicht der Fokus. Das Modul `unfocused` hängt eine Subclass ein: tao bekommt die echte Nachricht (Fokus-Ereignisse bleiben richtig), danach meldet `DefWindowProcW(WM_NCACTIVATE, 1, -1)` den Rahmen wieder als aktiv. `SetWindowSubclass` geht nur im Thread des Fensters, deshalb `run_on_main_thread`.
- **Was durchscheint, entscheidet CSS:** `paint()` setzt je Stufe (`TRANSPARENCY_LOOK`) `--color-backdrop`, `--color-shell-side` und `--color-shell-main` mit Alpha. `--color-bg` und `--color-sidebar` bleiben deckend.
- **Innerhalb der Hauptfläche keine flächigen `bg-bg` setzen:** das wäre ein deckender Fleck. `SplitView` zeichnet die Linien zwischen Bereichen per `outline`. Kleine Abdecker wie `HoverTime` und Code-Blöcke dürfen `bg-bg` behalten.

## Titelleiste (Wünsche des Besitzers)
- Die Marken der Fensterknöpfe sind eigene 10px-SVGs (`Glyph` in `TitleBar.tsx`). Zwischen den Knöpfen der App und den Fensterknöpfen steht ein Trennstrich.
- Das Remote-Control-Icon liegt per `InTitleBar` in der Titelleiste, ohne Titelleiste mit Beschriftung im Projektkopf.

## Stolperfallen
- **Radix-Pakete müssen dieselbe `@radix-ui/react-dismissable-layer` nutzen.** Eine zweite Version ließ Klicks im Popover an den Dialog darunter gehen. Popover ist fest auf `1.2.0`. Bei Updates alle Radix-Pakete zusammen anheben, in `pnpm-lock.yaml` prüfen, danach Vite mit `--force` starten.
- Text auf Akzent: immer `text-accent-fg`, nie `text-white` auf `bg-accent`. In `button.tsx` steht `text-accent-fg!`.
- Lange Listen in den Einstellungen zeigen drei Einträge und den Rest auf Klick: `useShown()` in `components/settings/show-more.tsx`.

## Prüfen
- Oberfläche: Vorschau im Browser (Eintrag Shell-Redesign), `?glass` für Transparenz. Der Sidecar der Brücke nutzt die echte `gh`-Anmeldung: Sync-Schalter im Assistenten ausschalten, bevor man weiterklickt.
- Transparenz im echten Fenster: `pnpm tauri dev` in `apps/desktop` mit `FORGE_DATA_DIR`, `WEBVIEW2_USER_DATA_FOLDER` und `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9334`.
- Nur den Fenstereffekt, ohne Sidecar: temporäres Cargo-Example (`examples/<name>/main.rs` mit eigener `tauri.conf.json`, `#[path]` auf `transparency.rs`), dahinter ein eigenes einfarbiges Fenster, dann Pixel vergleichen. Ohne `<name>.exe.manifest` mit Common-Controls 6 daneben startet es nicht (`C0000139`).
- **Keine Bildschirmfotos vom Desktop des Besitzers.** Nur Flächen aufnehmen, die eigene Testfenster ganz verdecken.
- Tests: `DesignPrompt.test.tsx`, `palette-actions.test.tsx`, `SetupWizard.test.tsx`, `phone-call.test.ts`, `db-settings.test.ts` (Migration).
