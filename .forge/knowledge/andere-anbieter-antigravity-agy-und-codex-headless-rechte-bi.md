---
title: "Andere Anbieter: Antigravity (agy) und Codex als Helfer, Rechte, Bilder (ask_provider, ProviderRuns, ProviderCard)"
summary: "Wie FORGE Antigravity und Codex für Claude laufen lässt, was mit echten CLIs gemessen wurde (Leseschutz, Windows-Sandbox, Bildordner, Überlastung) und wie Karte und Logos gebaut sind. Vor Änderungen an packages/sidecar/src/providers oder ProviderCard lesen."
tags: ["agenten","forge-tools","sidecar","windows","stolperfalle","chat","ui","telefon"]
updated: "2026-12-23T15:16:44.809Z"
---

# Entscheidungen des Besitzers (2026-12-23)
- Claude führt und beauftragt; eigene Sessions mit anderen Anbietern kommen später (ADR 0016). Bilder nur über die Abos, kein API-Key.
- Lesen (`ask_provider`) ohne Rückfrage, Schreiben (`delegate_task`) und Bilder (`generate_image`) wie andere Werkzeuge. Anbieter sind aus, bis der Nutzer sie einschaltet (nur lokal, nicht im Sync).
- Im Chat eine eigene, ruhige Karte mit dem Logo des Anbieters, nicht die allgemeine FORGE-Karte.

# Aufbau
- Sidecar `providers/`: `types.ts` (Adapter, neutrale Ereignisse), `antigravity.ts`, `codex.ts`, `provider-service.ts` (finden, installieren, anmelden), `provider-runs.ts` (Läufe, Bilder, Limits; `provider-runs/<id>/run.json` im Datenordner, 30 Tage), `image-target.ts` (Speicherziel prüfen). Werkzeuge: `sessions/provider-tools.ts`.
- Desktop: `workspace/ProviderCard.tsx` (Karte), `providers/ProviderLogo.tsx` (Logos als `<img>`, weil die Verlaufs-IDs im SVG sonst kollidieren), `providers/ImageDialog.tsx`, `settings/ProviderSettings.tsx`. Live über das Ereignis `provider.run` (Schlüssel sessionId und toolUseId).
- Telefon: Werkzeug `providers`. `test-gate.ts` zählt `delegate_task` als Änderung.
- Die Karte liest `Gespeichert:`/`Saved:` aus dem Werkzeugergebnis (Texte in `i18n/*/core/providers.ts`): beide Sprachen mitziehen.

# Erlaubt?
- Google erlaubt in Bedingungen (Ziffer 6) und FAQ, das unveränderte `agy` headless als Werkzeug aus einem anderen Harness zu starten, auch mit Konto. OpenAI schweigt zum Abo aus fremden Apps und empfiehlt für Automatisierung den API-Key. FORGE liest keine Anmeldedaten.

# Antigravity (gemessen mit agy 1.6.3, Windows 11)
- `--mode plan` ist KEIN Leseschutz, es hat Dateien geändert. Nur Verbotsregeln halten: `--settings '{"permissions":{"deny":["write_file(*)","command(*)","mcp(*)","execute_url(*)"]}}'` (gilt nur für den Lauf). In System-Temp darf agy immer schreiben: Tests in %TEMP% täuschen.
- `--no-server`, sonst hängt sich agy an einen gemeinsamen Hintergrundserver. Auftrag als JSON-Zeile über stdin.
- Braucht ein Schritt eine Freigabe, endet der Lauf mit `SUCCESS`, leerer `response` und `denied_actions`: kein Erfolg.
- **Überlastung:** Google meldete mehrfach `503 No capacity available for model …`. agy versucht es minutenlang still weiter; im JSON steht nur `step_type: error_message` ohne Text, der Grund nur im Log (`--log-file`). FORGE zeigt „Dienst überlastet“ und bricht nach 4 Minuten Stille ab. Kein Fehler in FORGE.
- Ohne Anmeldung öffnet jeder headless-Lauf den Browser und wartet: vorher `agy login --status`. `agy login` braucht keinen Code; der Code der Seite antigravity.google/oauth-callback gehört zu einem headless-Lauf und gilt nur dort.

# Codex (gemessen mit 0.180.0)
- Ohne `-c approval_policy="never"` lehnt `codex exec` jeden Befehl ab, sogar Lesen; die Sandbox bleibt trotzdem an.
- Windows: ohne `windows.sandbox` ist auch `workspace-write` nur lesend. FORGE setzt pro Lauf `unelevated` (ohne Adminrechte), außer der Nutzer hat in `config.toml` gewählt.
- Installer ohne Rückfragen: `CODEX_NON_INTERACTIVE=1`. Fortsetzen: Optionen vor `resume <id> -`.

# Bilder
- Codex: Auftrag mit `$imagegen`, Ergebnis `~/.codex/generated_images/<thread_id>/`. Antigravity: `~/.gemini/antigravity-cli/brain/<conversation_id>/`, nur oberste Ebene. Beides auch im Lesemodus. Kein Ereignis nennt das Bild, das Format steht nur im Auftragstext.

# FORGE-Werkzeuge im Agent SDK
- Der Handler bekommt `signal` (bricht bei Stop im Chat ab) und `_meta["claudecode/toolUseId"]`; in `SessionTool.run` als zweites Argument.
- Mit `CLAUDE_AUTO_BACKGROUND_TASKS` geht ein Aufruf nach 120 s in den Hintergrund und läuft weiter. Das Zwischenergebnis („is still running after …“) ist kein Ende: `IN_BACKGROUND` in `forge-tool.ts`.

# Testen
`test/providers.test.ts` spielt die CLIs mit `test/fixtures/providers/fake-cli.mjs` und aufgezeichneten Ausgaben, ohne Konto.
