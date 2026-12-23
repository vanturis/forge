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
- **Dieselben Funktionen für alle** (am selben Tag geändert; zuerst waren die Werkzeuge von FORGE, Verzweigen und Zurücksetzen
  Claude Code vorbehalten). Was das SDK von Claude Code mitbringt, ergänzt FORGE für die anderen:
  - Die Werkzeuge von FORGE über einen lokalen MCP-Server (`agents/forge-mcp-server.ts`), dazu `ask_user` und `present_plan`
    anstelle der eingebauten Werkzeuge für Rückfragen und Pläne (`agents/lead-tools.ts`).
  - Verzweigen, Löschen, Slash-Befehle und die Gespräche aus dem Terminal über das Protokoll des Programms
    (`agents/conversations.ts`). Kann es nicht bei einer Nachricht verzweigen, bekommt ein neues Gespräch den Verlauf als Text.
  - Zurückspulen über einen Git-Stand je Durchlauf (`agents/snapshots.ts`).
  - Arbeit weitergeben in jede Richtung: Auch Claude Code ist ein Helfer (`providers/claude.ts`).
- **Einstellungen und Erweiterungen je Programm** (`config/providers/`): Jedes behält seine eigenen Dateien für MCP-Server, Skills,
  Hooks, Plugins und Regeln. FORGE bearbeitet diese Dateien oder ruft das Programm auf und übersetzt keine Konfiguration in eine andere.
- **Kurze Texte** (Commit-Nachrichten, Titel, Zusammenfassungen) schreibt Claude Code, sonst wer angemeldet ist
  (`sessions/small-tasks.ts`); der Nutzer kann wählen.
- **Was die Programme nicht haben:** Antigravity nimmt keine Nachricht in einen laufenden Durchlauf und hat keinen Fast Mode.
  Dateien für Subagenten gibt es nur bei Claude Code.
- **Die Remote-Steuerung** zeigt jede Session in der App ihres Anbieters, über das, was die Programme dafür vorsehen:
  - Codex: die Methoden `remoteControl/*` von `codex app-server`. ChatGPT sieht einen Computer als einen Ort, deshalb ziehen die Sessions
    in einen gemeinsamen Prozess um (`agents/codex-hub.ts`). FORGE und das Handy verfolgen dieselben Durchläufe; wer eine Freigabe
    zuerst beantwortet, entscheidet.
  - Antigravity: `agy acp` hat keinen Schalter dafür. Eine Session, die nichts zu tun hat, läuft als `agy --remote-control` weiter
    (`agents/agy-remote.ts`), die nächste Nachricht aus FORGE holt sie zurück zu ACP. Die interne lokale Schnittstelle des Programms,
    mit der es ohne Wechsel ginge, benutzt FORGE nicht: Sie ist nicht dokumentiert und verlangt ein Token, das nicht für FORGE gedacht ist.
  - Bei beiden fragt ein Hook vor jedem Aufruf FORGE (`agents/remote-guard.ts`), weil dort das Handy die Rechte setzt.
- **Modelle und Denkaufwand kommen von den Programmen** und werden einen Tag lang behalten. Eine eigene Liste hat FORGE nicht.
- **Die Nutzung** kommt von `codex app-server` (`account/rateLimits/read`) und `agy usage --json`. Google nennt dort das Abo nicht.
- **Tokens anderer Anbieter** zählen nicht in die Statistik von Claude.
