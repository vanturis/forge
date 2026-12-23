<a href="0016-other-providers.md"><img src="../../.github/assets/flags/gb.svg" height="14" alt=""> English</a> · <img src="../../.github/assets/flags/de.svg" height="14" alt=""> Deutsch

# ADR 0016: Andere KI-Anbieter: Helfer von Claude und führend in Sessions

Datum: 2026-12-23 · Status: angenommen

## Ziel

Der Nutzer sagt im Chat „Nutz dafür Codex“ oder „Mach mir ein Bild“, und Claude gibt die Arbeit weiter. Zuerst mit
Antigravity (Google) und Codex (OpenAI), über die Abos des Nutzers.

## Entscheidungen

- **Claude führt, andere arbeiten zu.** Claude bekommt drei Werkzeuge: `ask_provider` (nur lesen), `delegate_task`
  (darf Dateien im Ordner der Session ändern) und `generate_image`. Mehrere Aufträge einer Antwort laufen
  gleichzeitig, auch im selben Ordner: Jede Karte zeigt nur die eigenen Änderungen, eine von beiden geänderte Datei wird genannt.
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
  Adminrechte. Bei Arbeit, die Claude weitergibt, schaltet FORGE den Schutz nie ab, auch nicht im Profil Autonomous.
- **Bilder über das Abo**, ohne API-Key. Kein Programm meldet das Bild in seiner Ausgabe, FORGE holt es aus dem Ordner
  des Gesprächs.

## Sessions, die andere Anbieter führen

- **Eine Schnittstelle, mehrere Programme.** Eine Session spricht mit `RuntimeSession`. Claude Code ist die eine Umsetzung,
  `agents/agent-session.ts` die andere. Sie liefert die Nachrichten des SDK von Claude Code, deshalb brauchen Verlauf, Karten,
  Freigaben, Tests, Auto-Commit und Telefon keinen zweiten Weg.
- **Ein Treiber je Protokoll**, nicht je Anbieter: `codex-driver.ts` für `codex app-server`, `acp-driver.ts` für das Agent Client
  Protocol (`agy acp`). Ein weiteres Programm mit ACP ist eine Zeile in `agents/index.ts` und ein Adapter in `providers/`.
- **Dauerverbindungen statt einzelner Aufrufe:** Nur sie fragen vor Änderungen und Befehlen, liefern Text live und lassen sich
  stoppen und fortsetzen. `agy --mode plan` und `codex exec` können niemanden fragen.
- **Wer führt, steht beim Start fest** (`sessions.agent`). Ein Gespräch kann nicht zu einem anderen Programm umziehen.
- **Nur mit Claude Code:** Verzweigen, Zurücksetzen, Nachrichten bearbeiten, Slash-Befehle, die Werkzeuge von FORGE (ein MCP-Server
  im Prozess des SDK von Claude Code), Arbeit weitergeben, Remote-Steuerung und Weitermachen nach einem Limit. Die Oberfläche blendet
  das aus, der Sidecar lehnt es ab.
- **Modelle und Denkaufwand kommen von den Programmen** und werden einen Tag lang behalten. Eine eigene Liste hat FORGE nicht.
- **Die Nutzung** kommt von `codex app-server` (`account/rateLimits/read`) und `agy usage --json`. Google nennt dort das Abo nicht.
- **Tokens anderer Anbieter** zählen nicht in die Statistik von Claude.
