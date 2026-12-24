---
title: "Einstellungen und Erweiterungen als Fenster, sofort offen (MenuDialog, WindowHost, Flackern, mcp.list known, UsageCard)"
summary: "Einstellungen und Erweiterungen sind große Fenster: Aufbau, Öffnen ohne Flackern, Untermenüs je Anbieter, Töne, wo neue Einstellungen hingehören, warum MCP-Liste und Nutzung zweistufig laden, dazu Nutzungskarte, Tooltips und Windows-Icon."
tags: ["ui","einstellungen","performance","stolperfalle","usage"]
updated: "2026-12-24T12:47:54.510Z"
---

# Einstellungen und Erweiterungen als Fenster (Wunsch des Besitzers, 2026-12-23)
Geht dem Absatz „Einstellungen“ im Eintrag zum Shell-Redesign vor.

- Gemeinsamer Rahmen `components/settings/MenuDialog.tsx`: Menü links mit gleitender Markierung, Seite rechts. `SettingsDialog.tsx` und `extensions/ExtensionsDialog.tsx` füllen ihn.
- Beide sind keine `View` mehr. Öffnen über `openSettings(section)` und `openExtensions(tab)`, Zustand `settingsOpen` und `extensionsOpen` in `stores/ui.ts`. `setView`, `openProject` und `openReport` schließen sie, sonst läge das Ziel verdeckt darunter.
- Töne hängen am Zustand (`lib/ui-sounds.ts`), nicht an Knöpfen.
- Chat-Fenster haben keine Einstellungen: Ein `openSettings` dort öffnet sie im Hauptfenster (`OPEN_SETTINGS` in `lib/chat-windows.ts`).
- Menügruppen in `components/settings/sections.ts`, Seiten in `components/settings/pages/`. Neue Seite: Id in `SETTINGS_SECTIONS` (`stores/ui.ts`), Symbol und Gruppe in `sections.ts`, Texte unter `views.settings.sections`, Fall in `Page()`. Suchwörter in `settings-index.ts`.
- Alles zu einer KI (Anmeldung, Standardmodell, Aufwand, Aufwand der Subagenten, Pfad) steht in ihrer Karte unter „Anbieter“, die Limits aller unter „Nutzung“, nicht unter „Sessions“.
- Subagenten-Aufwand: Claude Code über `CLAUDE_CODE_SUBAGENT_EFFORT`, Codex über `agents.default_subagent_reasoning_effort`, Antigravity 1.6.3 hat nichts (`SUBAGENT_EFFORT_PROVIDERS`).
- Einen API-Key für Claude gibt es nicht: `sessionEnv()` entfernt `ANTHROPIC_API_KEY` immer, ohne Einstellung.

# Öffnen ohne Flackern (Fehler vom 2026-12-23)
- `WindowHost` in `App.tsx` hängt beide Fenster im Leerlauf nach dem Start geschlossen ein und lässt sie gemountet (Schließen kann ausblenden). Nicht auf bedingtes Rendern umstellen. Nur den Code vorzuladen reicht nicht: `lazy` setzt beim ersten Rendern trotzdem aus, und React hält das Gerüst dann rund 300 ms.
- Wer schneller klickt, sieht `MenuDialogSkeleton`. Das ist ein eigenes Dialog-Fenster, deshalb öffnet das echte danach ohne Einblendung (`replaces`, `NO_ENTRY`), sonst blendet alles zweimal ein. `animate-none` braucht dort `!`: tailwind-merge kennt die eigenen `animate-*` nicht und lässt beide Klassen stehen.
- `stagger` nur beim Wechsel der Seite, nicht beim Öffnen: sonst erscheint erst ein leeres Fenster.
- Prüfen: in der Vorschau je Bild (`requestAnimationFrame`) die Deckkraft von Hintergrund, Fenster und Inhalt mitschreiben, einmal direkt nach dem Start und einmal später.

# Je Anbieter
- Erweiterungen haben ein Untermenü je Anbieter (`extensions/sections.ts`, `extensionKeys`): Bereiche, die ein Programm nicht kennt, fehlen dort. Regeln und Diagnose nutzen `settings/AgentTabs.tsx`.
- Im Sidecar je Programm eine Klasse in `config/providers/` (`ProviderConfig`); die RPCs `config.*`, `mcp.*`, `plugins.*` nehmen `agent`, ohne Angabe Claude Code.

# Sofort zeigen, dann nachladen (Vorgabe: Öffnen und Umschalten „so gut wie instant“)
Gemessen am 2026-12-23: `claude mcp list` 8 bis 10 s bei zehn Servern (fragt jeden an), Nutzung der Anbieter 2 s, `plugins.catalog` 1,4 s, alles andere Millisekunden.
- `mcp.list { known: true }` liest nur Konfigurationsdateien und den letzten Status, die normale Abfrage läuft dahinter. Server von claude.ai und Plugins stehen in keiner Datei: ihre Namen und Adressen merkt sich `mcp-seen.json` im Datenordner, keine Befehlszeilen (können Geheimnisse enthalten).
- `providers.usage { known: true }` liefert den letzten Stand (`provider-usage.json`, ohne Konto-Adresse). `UsageCard` lädt nach dem Start einmal vor, danach nur für die gezeigte Karte alle 5 Minuten, und nur für eingeschaltete Anbieter.
- `ProviderService.shownFacts` gibt alte Angaben sofort zurück und meldet Änderungen als `provider.updated`.

# Nutzungskarte unten links (`layout/UsageCard.tsx`)
Beim Öffnen eines Chats folgt die Karte dem Anbieter der Session, bei einem Entwurf der Wahl im Composer. `useChatUsage` in `components/workspace/chat-slot.ts` hängt am Chat und an der Anbieter-ID, nicht am ganzen Session-Objekt oder an der Karte. So überschreiben weder Streaming noch das Ein-/Ausklappen der Seitenleiste eine manuelle Wahl. In geteilter Ansicht bestimmt der fokussierte Bereich (`usagePane`, nur im Speicher) die Karte.

Bei veralteten Limits beide Caches prüfen. `server-events.ts` muss bei abgeschlossener Arbeit die richtige Abfrage ungültig machen (`keys.usage` für Claude, `keys.providerUsage` für die anderen). Sonst liest FORGE nach einer Codex-Antwort nur Claude neu. `ProviderService.noteWork` lässt zusätzlich den Ein-Minuten-Cache dieses Anbieters verfallen. Die Fünf-Minuten-Grenze dort bezieht sich nur auf das selbständige Messen für die Prognose. Auch ein Reset muss den Cache beenden, sonst bringt die Abfrage kurz danach die alten Zahlen wieder.

Klick auf das Logo wechselt zwischen Claude und den eingeschalteten Anbietern (`usageCard`, in den lokalen Prefs). Wer zur Wahl steht, kommt aus den Einstellungen und nicht aus `useProviders()`. Jede Karte zeigt die Tokens pro Sekunde ihres Anbieters (Messung: Eintrag „Neuen KI-Anbieter anbinden“).

# Tooltips über `title` (`ui/title-tooltips.tsx`)
FORGE nimmt den `title` weg, solange der Zeiger auf dem Element ist, sonst zeigt der Browser seinen eigenen zusätzlich. Zwei Fallen (Fehler vom 2026-12-23, zwei Tooltips am Logo): Klick, Tippen und Scrollen dürfen ihn nur ausblenden, nicht zurückgeben; und React schreibt einen geänderten `title` unter dem Zeiger zurück, das fängt ein MutationObserver ab. Logos und Symbole in Knöpfen bekommen keinen eigenen `title` (`ProviderLogo`).

# App-Icon unter Windows
Freigestelltes Zeichen ohne Kachel: Quelle `src/assets/logo-windows.svg` (Formen aus `logo-mark.svg` plus dünne dunkle Kontur für helle Taskleisten; bei Änderungen beide ziehen). Erzeugen: `pnpm tauri icon src/assets/logo-windows.svg -o <Temp-Ordner>` und nur `icon.ico`, `Square*.png` und `StoreLogo.png` übernehmen. `icon.icns` und die PNGs für macOS und Linux behalten die Kachel (`logo.svg`): `tauri icon` ohne `-o` überschriebe beides.
