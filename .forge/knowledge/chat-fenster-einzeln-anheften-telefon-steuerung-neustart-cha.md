---
title: "Chat-Fenster: einzeln anheften, Steuerung über forge_control, Neustart (chat_window_on_top, chatWindow.request)"
summary: "Warum Chat-Fenster einzeln im Vordergrund bleiben, wie Palette und forge_control sie bedienen, obwohl der Sidecar keine Fenster kennt, und wie die Nadel ein Update übersteht."
tags: ["chat-fenster","tauri","forge-tools","ui","update"]
updated: "2026-12-27T12:45:34.592Z"
---

## Anheften
- `alwaysOnTop` gilt **nur fürs Hauptfenster**. Bewusst so: Der Besitzer wollte nicht immer ganz FORGE anpinnen.
- Jedes Chat-Fenster wird einzeln angeheftet: Nadel oder Rechtsklick in seiner Kopfzeile, Palette im Hauptfenster.
- Die Shell merkt sich die angehefteten Fenster und sendet `chat-windows://changed` an alle. Chat-Fenster lesen danach ihren eigenen Stand neu.

## Steuerung aus dem Sidecar
Nur die Shell kann Fenster bedienen, der Sidecar weiß nichts davon. Das Hauptfenster meldet deshalb jede Änderung per `app.chatWindows` (auch nach einem Neustart des Sidecars), und `forge_control` (Bereich `chat_window`) schickt das Ereignis `chatWindow.request`, das das Hauptfenster ausführt. Anheften ohne offenes Fenster öffnet eines angeheftet.

## Update
`rememberChatWindows` speichert offene und angeheftete Fenster im localStorage, `reopenChatWindows` stellt sie danach wieder her.
