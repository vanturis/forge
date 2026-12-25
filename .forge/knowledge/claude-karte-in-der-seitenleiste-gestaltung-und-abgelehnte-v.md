---
title: "Claude-Karte in der Seitenleiste: Gestaltung und abgelehnte Varianten (UsageCard, UsageHero, PixelUsage)"
summary: "Wie die Karte unten links aussieht (Pixel-Eisen als Balken) und welche Designs der Besitzer abgelehnt hat; vor Änderungen an Karte, Update-Hinweis oder Dev-Badge lesen."
tags: ["ui","konvention","usage","update"]
updated: "2026-12-25T13:48:15.998Z"
---

Code: `apps/desktop/src/components/layout/UsageCard.tsx`, Bild in `components/ui/usage-scene.ts`.

## Aufbau seit 2026-12-25
- Kein Kasten: die Karte liegt flach auf der Seitenleiste.
- Kopf: links Zeichen und Name des Anbieters, rechts am Rand leise das Abo, beides bündig mit dem Balken. Das GitHub-Konto steht als Eintrag im Menü der Karte.
- Das knappste Limit (bei Claude immer die Woche) als glühendes Pixel-Eisen; ein Roboter hämmert am Ende der Füllung, solange eine Session dieses Anbieters arbeitet, daneben die Katze. Darunter Name, Reset und große Prozentzahl.
- Weitere Limits als Zeilen. Ab 80 % gelb, ab 95 % rot.
- Sessions von Claude haben kein Feld `agent`: für „arbeitet gerade“ `agentOf(session)` benutzen.
- Im Bild muss die Glut in den Körper gezeichnet werden, bevor `lightUp` läuft, sonst bleibt sie durchsichtig.

## Abgelehnt (nicht wieder vorschlagen)
- Das runde GitHub-Bild im Kopf neben dem Abo („unclean“, 2026-12-25; früher sollte es bleiben).
- Ein Pixel-Bild oben auf die Karte gesetzt: Bild und Anzeige sollen eins sein.
- Glas-, Blur- und Verlaufsflächen („wirkt billig“), leuchtender Rand.
- Ringe, Sparkline, geschätzte Token-Summe.
- Zu kleine, gedrängte Schrift.
