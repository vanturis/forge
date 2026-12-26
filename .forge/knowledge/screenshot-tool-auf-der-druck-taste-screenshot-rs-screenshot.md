---
title: "Screenshot-Tool auf der Druck-Taste entfernt (screenshot.rs, ScreenshotOverlay, screenshotKey)"
summary: "FORGEs eigenes Snipping-Tool auf der Druck-Taste wurde am 2026-12-15 auf Wunsch des Besitzers ausgebaut; nicht wieder einbauen ohne ausdrücklichen Auftrag."
tags: ["einstellungen","tauri","windows","konvention"]
updated: "2026-12-26T16:21:57.032Z"
verified: ["src-tauri/src/screenshot.rs","capabilities/screenshot.json","components/screenshot/","lib/screenshot.ts"]
---

# Screenshot-Tool auf der Druck-Taste: entfernt

Am 2026-12-15 auf Wunsch des Besitzers ausgebaut („ich verwende einfach das von Windows“). Anlass war der Speicher: das Overlay-Fenster wurde beim Start versteckt vorgebaut und hielt einen eigenen WebView2-Renderer (rund 40 MB privat, 80 MB Working Set).

Entfernt wurden (diese Pfade gibt es daher nicht mehr): `src-tauri/src/screenshot.rs`, `capabilities/screenshot.json`, `components/screenshot/`, `lib/screenshot.ts`, die Einstellung `screenshotKey` (Protokoll, Standardwerte, Einstellungsseite, Palette, App-Menü, Telefon `forge_settings`), die Crates `arboard`, `tauri-plugin-global-shortcut`, `xcap`, `zbus`, `image`, `objc2-foundation` sowie die nur dafür nötigen `windows-sys`- und `objc2-app-kit`-Features. Die macOS-Berechtigung „Bildschirmaufnahme“ braucht FORGE nicht mehr.

Bilder kommen weiter per Strg+V oder Datei in den Composer (`Composer.tsx` onPaste, `useAttachments`). Die Vorschau-Screenshots für Claude (`preview_screenshot`, UiCompare) sind etwas anderes und bleiben.

Eine in der Datenbank gespeicherte Zeile `screenshotKey` stört nicht: `getSettings` liest nur Schlüssel aus `DEFAULT_SETTINGS`.

Der alte Stand mit Hook, RegisterHotKey und Overlay steht in der Git-Historie (`git log --diff-filter=D -- apps/desktop/src-tauri/src/screenshot.rs`), falls es je zurück soll.
