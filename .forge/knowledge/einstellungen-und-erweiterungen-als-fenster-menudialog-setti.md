---
title: "Einstellungen und Erweiterungen als Fenster (MenuDialog, SettingsDialog, ExtensionsDialog, sections.ts, UsageCard)"
summary: "Seit 2026-12-23 sind Einstellungen und Erweiterungen große Fenster statt Ansichten: Aufbau, Öffnen, Töne, wo neue Einstellungen hingehören, dazu die umschaltbare Nutzungskarte und das Windows-Icon."
tags: ["ui","einstellungen","konvention","stolperfalle","branding"]
updated: "2026-12-23T16:38:28.479Z"
---

# Einstellungen und Erweiterungen als Fenster (Wunsch des Besitzers, 2026-12-23)
Geht dem Absatz „Einstellungen“ im Eintrag zum Shell-Redesign vor.

- Gemeinsamer Rahmen `components/settings/MenuDialog.tsx`: Menü links mit gleitender Markierung, Seite rechts, `stagger` je Seite. `SettingsDialog.tsx` und `extensions/ExtensionsDialog.tsx` füllen ihn.
- Beide sind keine `View` mehr. Öffnen über `openSettings(section)` und `openExtensions(tab)`, Zustand `settingsOpen` und `extensionsOpen` in `stores/ui.ts`. `setView`, `openProject` und `openReport` schließen sie, sonst läge das Ziel verdeckt darunter.
- `WindowHost` in `App.tsx` lädt den Code beim ersten Öffnen und lässt das Fenster danach gemountet, damit das Schließen ausblenden kann. Nicht auf bedingtes Rendern umstellen.
- Töne hängen am Zustand (`lib/ui-sounds.ts`): öffnen, schließen, Seitenwechsel. Nichts an Knöpfe hängen.
- Chat-Fenster haben keine Einstellungen: Ein `openSettings` dort öffnet sie im Hauptfenster (`OPEN_SETTINGS` in `lib/chat-windows.ts`).
- Menügruppen in `components/settings/sections.ts`, Seiten in `components/settings/pages/`. Neue Seite: Id in `SETTINGS_SECTIONS` (`stores/ui.ts`), Symbol und Gruppe in `sections.ts`, Texte unter `views.settings.sections`, Fall in `Page()`. Suchwörter wie bisher in `settings-index.ts`.
- Alles zu einer KI (Anmeldung, Standardmodell, Aufwand, Pfad) steht in ihrer Karte unter „Anbieter“, die Limits aller unter „Nutzung“, nicht unter „Sessions“.

# Nutzungskarte unten links (`layout/UsageCard.tsx`)
Klick auf das Logo wechselt zwischen Claude und den eingeschalteten Anbietern (`usageCard`, in den lokalen Prefs). Wer zur Wahl steht, kommt aus den Einstellungen und nicht aus `useProviders()`, sonst startete FORGE beim Öffnen die fremden Programme.

# App-Icon unter Windows
Freigestelltes Zeichen ohne Kachel: Quelle `src/assets/logo-windows.svg` (Formen aus `logo-mark.svg` plus dünne dunkle Kontur für helle Taskleisten; bei Änderungen beide ziehen). Erzeugen: `pnpm tauri icon src/assets/logo-windows.svg -o <Temp-Ordner>` und nur `icon.ico`, `Square*.png` und `StoreLogo.png` übernehmen. `icon.icns` und die PNGs für macOS und Linux behalten die Kachel (`logo.svg`): `tauri icon` ohne `-o` überschriebe beides.
