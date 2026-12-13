---
title: "Bilder aus Tool-Ergebnissen im Chat (ToolImages, sessions.toolImages, inlineImages), Pfade relativ zum cd"
summary: "Wie FORGE Bilder aus Tool-Ergebnissen (Read einer PNG, Screenshots, auch von Subagenten) inline zeigt und wie Pfade in Tool-Ausgaben relativ zum cd-Ordner des Befehls aufgelöst werden."
tags: ["chat","ui","sidecar","einstellungen","stolperfalle"]
updated: "2026-12-13T00:32:21.229Z"
---

# Bilder aus Tool-Ergebnissen im Chat

- Der Normalizer (`packages/sidecar/src/claude/normalize.ts`) speichert von einem tool_result nur Text; Bildblöcke werden zur Zeile `[Bild]`, seit 2026-12 zusätzlich `content.images` (Anzahl). Die Bilddaten stehen nur im Transkript von Claude Code (Datenbank bleibt klein).
- Ältere Events ohne `images`: `resultImages()` in `ToolCard.tsx` zählt die `[Bild]`-Zeilen.
- Laden: RPC `sessions.toolImages` ({sessionId, toolUseId, agentToolUseId}) in `SessionService.toolImages`. Sucht erst im Haupttranskript, dann (agentToolUseId = `use.parentToolUseId`) im Transkript des Subagenten (`runtime.subagentHistory`). Subagenten-Bilder stehen NICHT im Haupttranskript. Transkripte werden 10 s gecacht (`transcriptCache`), weil jede Bildkarte einzeln fragt; bei Fehlschlag wird der Cache geleert, denn das Ergebnis landet einen Moment nach dem Event im Transkript (Frontend versucht es 4x im Sekundentakt).
- `sessions.images` (per seq) gibt es weiter für Anhänge von Nutzernachrichten; für Tool-Ergebnisse nicht mehr nutzen, weil aus dem Transkript nachgeladene Subagenten-Events negative seqs haben (`subagent-history.ts`).
- UI: `ToolImages`/`PreviewShot` in `components/workspace/PreviewShot.tsx`, Rechtsklick: vergrößern, Bild kopieren (als PNG, die Zwischenablage des WebView nimmt nur PNG).
- Einstellung `inlineImages` (Standard an): aus = Knopf „Bild anzeigen“. Verdrahtet in Settings-Schema, DEFAULT_SETTINGS, SettingsView (Bedienung), Palette-Schalter, Telefon (`forge_settings` inline_images).

# Subagent-Ansicht (TaskThread.tsx)
- Statuszeile `AgentStatus`: Zustand, subagent_type, Modell, Laufzeit, Werkzeugaufrufe, Tokens; „In den Hintergrund“ (Vordergrund-Subagent, steht in `session.subagents`) bzw. „Stoppen“ (Hintergrund, steht in `session.background`).
- Eingabe nimmt Anhänge (Einfügen, Ziehen, Büroklammer); `sessions.messageTask` hat `attachments`. Drag and Drop: `useAttachments(key, { exclusive: true })`, sonst bekäme auch der Chat-Composer darunter die abgelegten Dateien (Tauri-Drop-Event ist fensterweit).

# Pfade in Tool-Ausgaben
- Relative Pfade wurden immer vom Projektordner aus gelesen. Bei `cd /c/x/mp && grep ...` liefert grep Pfade relativ zu mp → „nicht gefunden“. Lösung: `FileLinkBase`-Context in `file-links.tsx`, gesetzt von `ToolCard` aus `callDir()` (cd/Set-Location/pushd am Befehlsanfang, `path` von Grep/Glob); `FileLink` löst mit `resolveRef()` auf. Liegt das Ergebnis außerhalb des Projekts, öffnet der Klick den Explorer.
