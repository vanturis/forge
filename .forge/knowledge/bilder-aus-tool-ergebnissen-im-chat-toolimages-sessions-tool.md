---
title: "Bilder im Chat: Tool-Ergebnisse und gesendete Bilder (ToolImages, SentImages, transcript-images, imageUrl)"
summary: "Wie FORGE Bilder aus Tool-Ergebnissen, von Subagenten und aus eigenen Nachrichten schnell aus GB-großen Transkripten holt und zeigt, und wie Pfade relativ zum cd-Ordner aufgelöst werden."
tags: ["chat","ui","sidecar","performance","stolperfalle"]
updated: "2026-12-26T16:20:16.624Z"
---

# Woher die Bilder kommen
- Die Datenbank speichert nur Text und `content.images` (Anzahl). Bilddaten stehen im Transkript von Claude Code; für andere Anbieter und für **gesendete Bilder aller Anbieter** (seit 2026-12-26, `turns.ts` `keepImages`) im `ToolImageStore`, 30 Tage.
- **Transkripte werden über 1 GB groß**, der Subagenten-Ordner einer Session 2 GB. Nie über das SDK (`getSessionMessages`) lesen. `sessions/transcript-images.ts` liest die Datei **vom Ende rückwärts** in 4-MB-Blöcken, nur so weit wie nötig, und merkt sich die Stellen nach tool_use_id und uuid. Gemessen: erstes Bild 5,1 s auf 15 ms.
- Subagenten: `<session>/subagents/agent-<id>.meta.json` nennt in `toolUseId` den Agent-Aufruf (`claude/transcripts.ts`). So wird nur dessen Datei gelesen. Auch `subagentHistory` nutzt das.
- Transkript-Ordner: `<claudeHome>/projects/<cwd, alles außer a-zA-Z0-9 als ->`, sonst in allen Projektordnern suchen.
- Das Ergebnis landet einen Moment nach dem Event im Transkript: das Frontend versucht es 4x im Sekundentakt.

# Anzeige
- `imageUrl()` (`lib/image-url.ts`) statt `data:`-Adressen: ein Blob wird einmal dekodiert. `fetch("data:…")` blockt die CSP, dafür `imageBlob()`.
- Bilder laden erst in der Nähe des sichtbaren Bereichs (`useNearView`). Unbekannte Größe bleibt im 16:10-Kasten, damit der Chat nicht springt.
- Gesendete Bilder: Kacheln (`SentImages.tsx`), Klick zeigt sie groß; nicht auffindbar oder Anzahl passt nicht: Namens-Chips. Im Composer Kacheln in `AttachmentList.tsx`, Klick fügt dort die Bildmarke ein.
- Einstellung `inlineImages` aus: Knopf „Bild anzeigen“ bzw. Namens-Chips.

# Subagent-Ansicht (TaskThread.tsx)
- Baut nur die letzten 40 Schritte, ältere beim Hochscrollen (`LatestRows.tsx`).
- Vordergrund-Subagenten stehen in `session.subagents`, solche im Hintergrund in `session.background`.
- Anhänge: `useAttachments(key, { exclusive: true })`, sonst bekommt auch der Composer darunter die abgelegten Dateien.

# Pfade in Tool-Ausgaben
- Bei `cd /c/x/mp && grep …` sind Pfade relativ zu mp: `FileLinkBase` in `file-links.tsx`, gesetzt von `ToolCard` aus `callDir()`. Außerhalb des Projekts öffnet der Klick den Explorer.
