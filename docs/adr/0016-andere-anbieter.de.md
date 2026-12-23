<a href="0016-other-providers.md"><img src="../../.github/assets/flags/gb.svg" height="14" alt=""> English</a> · <img src="../../.github/assets/flags/de.svg" height="14" alt=""> Deutsch

# ADR 0016: Andere KI-Anbieter als Helfer von Claude

Datum: 2026-12-23 · Status: angenommen

## Ziel

Der Nutzer sagt im Chat „Nutz dafür Codex“ oder „Mach mir ein Bild“, und Claude gibt die Arbeit weiter. Zuerst mit
Antigravity (Google) und Codex (OpenAI), über die Abos des Nutzers.

## Entscheidungen

- **Claude führt, andere arbeiten zu.** Claude bekommt drei Werkzeuge: `ask_provider` (nur lesen), `delegate_task`
  (darf Dateien im Ordner der Session ändern) und `generate_image`. Eigene Sessions mit anderen Anbietern gibt es
  noch nicht: Freigaben, Verlauf, Subagenten und Kontext hängen an Claude Code.
- **Lesen und Schreiben sind zwei Werkzeuge**, kein Schalter. So greifen Profile und Freigaben ohne Sonderfall:
  Lesen läuft ohne Rückfrage, Schreiben fragt in Safe und Balanced.
- **Nur die offiziellen, unveränderten Programme** (`agy`, `codex`), mit der Anmeldung des Nutzers. FORGE liest keine
  Zugangsdaten. Google erlaubt das ausdrücklich („calling it as a tool or subagent from another harness“, Bedingungen
  und FAQ, gelesen am 2026-12-23). OpenAI empfiehlt für Automatisierung einen API-Key und äußert sich nicht zum Abo;
  das steht in den Einstellungen.
- **Aus, bis der Nutzer einschaltet:** Inhalte der Projekte gehen dann an Google oder OpenAI. Die Einstellung gilt nur
  für diesen Computer und wird nicht synchronisiert.
- **Schutz durch die Programme selbst**, gemessen statt angenommen: `agy --mode plan` hat trotzdem Dateien geändert,
  deshalb setzt FORGE Verbotsregeln für den einzelnen Lauf. Codex läuft in seiner Sandbox, unter Windows in der ohne
  Adminrechte. FORGE schaltet den Schutz nie ab, auch nicht im Profil Autonomous.
- **Bilder über das Abo**, ohne API-Key. Kein Programm meldet das Bild in seiner Ausgabe, FORGE holt es aus dem Ordner
  des Gesprächs. Ein Tageslimit schützt das Abo.

## Weg zu eigenen Sessions

`packages/sidecar/src/providers/types.ts` übersetzt die Ausgaben in gemeinsame Ereignisse (Text, Schritt, Datei,
abgelehnt, Ende). Für eigene Sessions mit Freigaben kämen `agy acp` und `codex app-server` in Frage.
