---
title: "Flüssiger Chat: Scrollen, Nachrücken, Unschärfe (measure-ahead, glide, EventFold, EffortSlider, events_type)"
summary: "Was den Chat ruckeln ließ, wie es gelöst ist und welche Regeln für Animationen, Zeilen und Abfragen gelten; vor Änderungen an SessionThread, Subagenten-Ansichten oder Dauer-Animationen lesen."
tags: ["performance","chat","ui","stolperfalle"]
updated: "2026-12-26T16:19:48.647Z"
---

Stand 2026-12-26, gemessen im echten Fenster mit einer Kopie der großen Datenbank (3,5 GB, Sessions bis 274.000 Ereignisse).

## Regeln
- **In Dauer-Animationen nie das Layout abfragen** (`clientWidth`, `getBoundingClientRect`). Der Effort-Regler tat das in jedem Bild und ließ den ganzen Chat neu berechnen (275 ms je 80 Bilder Scrollen). Breite über ResizeObserver, Takt über Timer.
- **Einblend-Animationen mit `backwards`, nicht `both`** (`styles.css`): Eine gehaltene Animation behält ihre Ebene, der `backdrop-filter` der Eingabeleiste zeigte den Text dann scharf und verwischt zugleich.
- **Zeilenhöhen vorab messen** (`measure-ahead.ts`): Beim Hochscrollen in nie gebaute Zeilen korrigierte der Virtualizer die Position 46- bis 121-mal, das bricht den Schwung des Mausrads. Im Leerlauf werden die Zeilen darüber gebaut und gemessen, danach 0 Korrekturen. Zeilen dürfen deshalb beim Bauen nichts Teures laden.
- **Neue Inhalte gleiten** (`glide.ts`): Position sofort richtig, Zeilen laufen per transform nach (`composite: "add"`). Der Rahmen braucht `overflow-y-clip`, sonst zählt der Weg als Scrollhöhe. Während des Vorabmessens kein Gleiten (`measuring`).
- **Ereignisse fortschreiben statt neu durchlaufen**: `EventFold` (`lib/event-fold.ts`) für alles, was je Ereignis über den Verlauf rechnet.
- **SQLite:** Index `events_type (session_id, type, seq, ts)` wird beim Start angelegt (einmalig ca. 3,4 s, 103 MB). `+seq` in den Abfragen ist Absicht, sonst nimmt SQLite den Primärschlüssel. Tagesbericht 731 auf 60 ms.

## Messen
Debug-App mit `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=…` und dem CDP-Profiler, Datenkopie wie im Eintrag zu RAM und CPU. Projektordner müssen existieren, sonst zeigt FORGE keinen Chat. Per CDP geschickte Mausrad-Ereignisse gleiten nicht, echte schon.
