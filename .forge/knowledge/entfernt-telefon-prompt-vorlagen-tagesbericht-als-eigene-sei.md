---
title: "Entfernt: Telefon, Prompt-Vorlagen, Tagesbericht als eigene Seite (Entscheidung 2026-12-27)"
summary: "Was der Besitzer aus FORGE gestrichen hat und warum, was bewusst blieb und wo Reste alter Installationen aufgeräumt werden. Lesen, bevor man etwas davon wieder einbaut oder ein alter Eintrag das Telefon nennt."
tags: ["konvention","einstellungen","projekte","sidecar","stolperfalle"]
updated: "2026-12-27T13:08:10.029Z"
verified: ["phone-service.ts","NOT_ON_PHONE","phone-call.test.ts"]
---

# Entfernt: Telefon, Prompt-Vorlagen, Tagesbericht als eigene Seite (Entscheidung 2026-12-27)

Entscheidung des Besitzers (2026-12-27) nach einer Durchsicht, was für die Allgemeinheit zu viel ist. Grundlage: 14 aktive Installationen in 30 Tagen, das Telefon wurde fast nur auf dem PC des Besitzers benutzt.

## Gestrichen, nicht wieder einbauen
- **Telefon** (SIP, Tischtelefon, Sprachmodelle, Anrufe bei Freigaben): kaum genutzt, aber jede neue Funktion musste dort mitgebaut werden. Die Projektregel „alles auch am Telefon“ gibt es nicht mehr. Nennt ein älterer Eintrag noch ein Telefon-Werkzeug oder die entfernten Namen `phone-service.ts`, `NOT_ON_PHONE` (heute `NOT_IN_CONTROL`) oder `phone-call.test.ts`, ist das überholt; was die KI in FORGE steuern kann, steht jetzt in `packages/sidecar/src/control/`. Unterwegs dient die Remote-Steuerung der Anbieter-Apps.
- **Prompt-Vorlagen**, auch das automatische Lernen. Vorschläge im Eingabefeld bleiben: grauer Text, Tab übernimmt (`promptSuggestions`, standardmäßig an).
- **Tagesbericht als eigene Seite**: jetzt Reiter unter Einstellungen, Nutzung (`openReport` im UI-Store).
- **Fünf der elf Regeln der Sperrliste**, siehe Eintrag zur Sperrliste.

## Ausdrücklich geblieben
Antigravity, Pixel-Bilder und Effekte, Standard-Rechteprofil. „Der Rest so lassen wie es ist.“

## Reste alter Installationen
- Zwei angehängte Migrationen in `persistence/db.ts` löschen Anrufe, Vorlagen und ihre Einstellungen. `removeLeftovers` in `app.ts` löscht die Geheimnisse (SIP, OpenAI, Gemini, Tischtelefon).
- **Sync mit PCs, die noch eine ältere Version haben:** `isRetired` in `sync/sync.ts` übergeht deren Telefon- und Vorlagen-Einträge. Nicht entfernen, solange solche Versionen laufen, sonst tauchen sie als „nur auf diesem PC“ auf oder wandern hin und her.
- Alte Backups lassen sich weiter einlesen, unbekannte Teile werden übergangen.
- Git-Stand davor: lokales Tag `vor-umbau-telefon`.
