---
title: "Karten im Chat auf- und zuklappen ohne Ruckeln (fit-card, useExpandHold, Collapse, Virtualizer)"
summary: "Warum Karten im Chat beim Aufklappen sprangen und was neue aufklappbare Karten beachten müssen; dazu, wie man solche Bewegungen richtig misst."
tags: ["chat","ui","stolperfalle","preview"]
updated: "2026-12-27T17:29:25.158Z"
---

# Entscheidungen
- MCP-Karten zeigen wie FORGE-Karten nur eine Zeile, Eingabe und Ausgabe erst auf Klick (Wunsch des Besitzers, 2026-12-27). Bilder bleiben sichtbar.
- MCP hat eine feste Farbe (Cyan), die nicht mit dem Farbschema wechselt.
- Beim Aufklappen bleibt die Kopfzeile stehen. Gescrollt wird nur so weit, bis die offene Karte zu sehen ist; im Fokus-Modus gar nicht.

# Stolperfallen
- Eine Karte mit `w-fit` springt in der Breite, sobald die Details eingebaut werden. Deshalb `HighlightBox` mit `fit-card`: Die Details zählen nicht zur Breite und liegen von Anfang an in voller Breite. `Collapse` muss ein direktes Kind der Box sein.
- Am Ende des Chats hält das Mitlaufen jedes Wachsen für neuen Inhalt und startet je Bild ein neues Gleiten. `useExpandHold` setzt das für 400 ms aus. Es greift bei jedem `button[aria-expanded]` ohne `aria-haspopup`.
- Der Virtualizer rendert eine neue Zeilenhöhe erst nach dem Bild, die Zeilen darunter hängen dann bis 85 px nach. Während des Haltens rendert `ChatPanel` deshalb mit `flushSync` im ResizeObserver.

# Messen
`getBoundingClientRect` in einem Task nach dem Bild zeigt bei Bildern über 16 ms falsche Werte, weil Chrome die Animationsuhr dann weiterstellt. Was wirklich gezeichnet wird, liefert ein neuer `IntersectionObserver` je Bild (`boundingClientRect` der Einträge).
