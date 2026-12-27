<a href="SECURITY.md"><img src="../.github/assets/flags/gb.svg" height="14" alt=""> English</a> · <img src="../.github/assets/flags/de.svg" height="14" alt=""> Deutsch

# FORGE – Security- und Permission-Konzept

Sicherheitslücken bitte vertraulich melden, wie in [SECURITY.md](../SECURITY.de.md) beschrieben.

## Grundsätze

1. **Keine lokale Schnittstelle für die UI.** UI und Sidecar sprechen über stdin/stdout. Es gibt keinen localhost-Port.
2. **Webview mit minimalen Rechten.** Tauri-Capabilities: `core:default`, `dialog:allow-open`, `opener:allow-open-url` für `https://` sowie `http://localhost:*` und `http://127.0.0.1:*` (Dev-Server). Kein Shell-, FS- oder HTTP-Plugin. CSP ohne externe Quellen (nur GitHub-Avatare als Bilder). `freezePrototype` ist aus, weil Editor- und Terminal-Bibliotheken beim Laden Prototyp-Methoden setzen; es werden keine fremden Inhalte geladen.
3. **Kein Shell-Interpolieren.** Alle Prozesse (`git`, `gh`, `claude`) starten mit `spawn(cmd, args[], {shell:false})` und explizitem `cwd`.
4. **Validierung an der Grenze.** Jede RPC-Anfrage wird im Sidecar mit Zod geprüft. Pfade werden kanonisiert, auch über Symlinks und Junctions hinweg (`projects.readFile`, `projects.listFiles`); Datei- und Git-Operationen außerhalb des Projektordners werden abgelehnt. Git bekommt Pfade als literale Pathspecs (`GIT_LITERAL_PATHSPECS=1`), Zeichen wie `[` oder `*` im Dateinamen wählen also keine weiteren Dateien aus. `FORGE_NODE` und `FORGE_SIDECAR` wirken nur in Debug-Builds; `term_open` akzeptiert nur ein vorhandenes Verzeichnis und eine Datei namens `claude`, `claude.exe` oder `claude.cmd`.
5. **Keine Credentials in FORGE.** Claude-Anmeldung macht die CLI, GitHub-Anmeldung `gh auth`. FORGE liest `~/.claude/.credentials.json` nicht und speichert keine Tokens. Einzige Ausnahme: Lehnt GitHub die anonyme Update-Abfrage ab (Ratenlimit), holt FORGE für diesen einen Abruf das Token der gh-Anmeldung über `gh auth token` (siehe ADR 0013). `ANTHROPIC_API_KEY` wird erkannt, nie angezeigt, und standardmäßig aus Session-Umgebungen entfernt.
6. **Was FORGE selbst ins Netz schickt.** Projektdaten bleiben lokal. Eigene Anfragen von FORGE:
   - **Nutzungsstatistik (standardmäßig an, Einstellungen > Über FORGE > Datenschutz):** Vor dem Ende des Einrichtungsassistenten geht nichts raus. Danach und nach der Sync-Frage weist FORGE einmal darauf hin und bietet das Ausschalten an; wer den Dialog schließt, sieht ihn beim nächsten Start erneut. Ein früheres „Nein“ bleibt bestehen. Eingeschaltet schickt FORGE alle 5 Minuten anonyme Summen an `https://forge.vanturis.de` (zufällige Installations-ID, Version, Betriebssystem, Sprache der Oberfläche, Art der Abos bei Claude und ChatGPT, Zählerstände wie Tokens je Modell, Durchläufe je Anbieter, Sessions, Werkzeugaufrufe, Commits durch FORGE, Projekte und Agenten). Keine Inhalte, Namen oder Pfade; von Werkzeugaufrufen und Commits nur die Anzahl. Abschalten löscht den Datensatz beim Dienst. Details in `packages/sidecar/src/stats/usage-stats.ts`.
   - **Updates:** Release-Liste und Dateien von der GitHub-API, jede Datei mit Ed25519-Signatur geprüft (ADR 0013).
   - **Claude-Code-Version:** beim Start und danach alle sechs Stunden die Versionsnummer von `https://downloads.claude.ai/claude-code-releases/<latest|stable>` (derselbe Endpunkt wie der offizielle Installer, Kanal aus `autoUpdatesChannel`), ohne mitgeschickte Daten. Das Update selbst führt `claude update` aus.
   - **Codex und Antigravity, falls installiert:** Beim Start lässt FORGE die Programme selbst nach Updates suchen und sie installieren (`codex doctor`, `codex update`, `agy update`). Was sie dabei senden, bestimmen sie.

## Permission-Profile

Siehe [ADR 0004](adr/0004-permission-profile.de.md). Kurz:

| Profil | Claude-Modus | Rückfragen |
|---|---|---|
| Safe | `default` | jede Anfrage, kein „für Session erlauben", keine Web-Tools |
| Balanced | `acceptEdits` | Edits im Projekt automatisch, Befehle mit Freigabe |
| Autonomous | `bypassPermissions` | keine; Standard für neue Projekte, per Tag `sandbox-only` pro Projekt abschaltbar |

Wirksamkeit ist getestet: `session-service.test.ts` prüft die übergebenen Modi, `real-claude.e2e.test.ts`
prüft mit echter CLI, dass Safe eine Freigabe anfordert und eine Ablehnung die Ausführung verhindert.

## Harte Sperrliste (alle Profile)

Umgesetzt als `PreToolUse`-Hook (`policy/guard.ts`). Sie wirkt auch bei `bypassPermissions`, weil Hooks vor
der Rechteprüfung laufen. Blockiert werden u. a.:

- `git push --force` / `-f` / `--force-with-lease` / `+refspec` / `--mirror` / `--prune`
- `git reset --hard`, `git clean -f…`
- rekursives Löschen von `/`, `~`, `$HOME`/`${HOME}`, Laufwerkswurzeln (auch `/c/`, `/mnt/c`), mit `--`, Langoptionen oder angehängtem `/*` bzw. `\*`; `Remove-Item`/`rd /s` auf Laufwerkswurzeln und `$env:USERPROFILE`; Formatieren von Datenträgern
- Datei-Tools und Befehle auf `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.kube`, `~/.config/gh`, `~/.git-credentials`, `~/.npmrc`, `~/.netrc`, `~/.pgpass`, `~/.docker/config.json`, `~/.claude/.credentials.json`, Browserprofilen, Windows-Credential-Store. `~` wird dabei immer gegen das echte Benutzerverzeichnis aufgelöst.
- Grep und Glob, wenn ihr Muster oder ihr Suchordner einen dieser Ordner erreichen kann
- ein Permission-Modus über dem Profil: Meldet Claude Code einen höheren Modus (etwa nach einem Wechsel über Remote Control), setzt FORGE ihn zurück (Regel `permission-mode`); klappt das nicht, wird die Session beendet

Unter Einstellungen → Sperrliste lässt sich jede Regel einzeln ausschalten (Setting `disabledPolicyRules`, gilt global
für alle Projekte und Profile ab dem nächsten Tool-Aufruf). Alle sechs Regeln sind
standardmäßig an. Sie decken nur ab, was sich nicht rückgängig machen lässt, dazu Zugangsdaten: Mehr Regeln hielten gewollte
Arbeit auf (Entscheidung des Besitzers, 2026-12-27). Normales Pushen, das Löschen von Branches und Schreiben außerhalb des
Projekts sind erlaubt; wer die Datei-Tools im Projekt halten will, nimmt das Tag `project-files-only`. Regeln älterer
Versionen in der gespeicherten Liste werden ignoriert. Nicht abschaltbar sind die
Profil-Regeln (`profile-tool`, `permission-mode`) und `guard-error`.

Jede Blockade wird als `policy.blocked`-Event angezeigt und in `approvals` auditiert. Schlägt die Prüfung selbst
oder das Protokollieren fehl, wird der Aufruf abgelehnt (Regel `guard-error`).

**Grenzen:** Die Sperrliste arbeitet mit Mustern auf Befehlstexten. Sie ist eine Leitplanke, keine Sandbox.
Ein verschleierter Befehl (z. B. per Skript-Datei) kann sie umgehen. Schreibzugriffe außerhalb des
Projekts werden nicht eingeschränkt. Autonomous ist trotzdem der Standard
(Entscheidung in ADR 0004). Für Projekte mit erhöhtem Risiko gibt es das Tag `sandbox-only`.

## Commits

`git.commit` committet ausschließlich die im UI ausgewählten Dateien (`git commit --only -- <pfade>`).
Vorher wird geprüft: keine Konflikte, Dateien haben tatsächlich Änderungen, keine sensiblen Dateien
(`.env`, Schlüssel, Zertifikate, Credentials) und keine Build-Artefakte. Geprüft werden nur Dateinamen und
Pfade, nicht der Inhalt: Die Inhaltsprüfung brauchte einen git-Aufruf pro Datei und machte Commits zu langsam.
Bei Treffern fragt FORGE nach, ob trotzdem committet werden soll, und zeigt die betroffenen Dateien mit Grund.
Committet wird nur nach ausdrücklicher Bestätigung.
Von sich aus pusht FORGE nur in Projekten mit dem Tag `auto-push`. Claude darf auf `main` und `master` pushen; Force-Pushes sind gesperrt.

**Branches löschen** (`git.deleteBranch`) ist eine Aktion im Git-Bereich. Gelöscht wird nur lokal. Der aktuelle Branch, `main`, `master` und der
Standard-Branch von `origin` sind gesperrt, ebenso Branches, die in einem Worktree ausgecheckt sind. Branches mit Commits,
die in keinem anderen Branch stehen, löscht FORGE erst nach einer zweiten Bestätigung. Beim Entfernen eines Agenten kann
sein Branch auf ausdrücklichen Wunsch ohne Merge mitgelöscht werden.

**Wiederherstellen** (`git.restoreTo`) holt die Dateien des Projektordners auf den Stand eines Commits zurück
(`git restore --source=<commit> --staged --worktree -- .`). Branch und Verlauf bleiben unverändert, das Ergebnis
sind neue, nicht committete Änderungen. Offene Änderungen inklusive neuer Dateien sichert FORGE vorher als Git-Stash.
Die Commit-Kennung muss hexadezimal sein; während eine Session im Projekt arbeitet, ist Wiederherstellen gesperrt.

## Redaction

Tool-Eingaben und -Ausgaben werden vor dem Speichern durch `policy/redact.ts` geschickt (API-Keys inkl.
`sk-proj-`/`sk-svcacct-`, GitHub-/GitLab-/Slack-Tokens, AWS-Keys, Bearer-Header, `password=`-Muster auch als
JSON-Schlüssel, Zuweisungen an `*_TOKEN`/`*_SECRET`/`*_KEY`/`*_PASSWORD`, Passwörter in URLs, Private Keys).
Textfelder in Tool-Eingaben werden vor dem Speichern auf 20.000 Zeichen gekürzt; die Freigabe gilt trotzdem
für die vollständige Eingabe. Die Diagnose zeigt keine
E-Mail-Adresse oder Org-Daten der Claude-Anmeldung.

## Andere KI-Anbieter (ADR 0016)

- **Sessions, die ein anderer Anbieter führt,** durchlaufen dieselben Prüfungen wie die von Claude Code. FORGE startet
  `codex app-server` mit der Freigaberegel `untrusted` und `agy acp` im fragenden Modus, beide fragen also vor jeder Änderung und
  jedem Befehl. Zuerst antwortet die Sperrliste, dann der Modus der Session, dann du. Befehle, die sicher nur lesen,
  laufen ohne Rückfrage (`agents/read-only.ts`). Im Planmodus läuft Codex in seiner Sandbox `read-only`, unter
  Windows ohne sie, weil sie dort auch lesende Befehle verweigert. FORGE selbst lehnt beim Planen jede Änderung ab.
- **Ein Hook von FORGE steht vor jedem Aufruf** dieser Sessions, auch vor dem, was die Programme ohne Rückfrage tun: Dateien lesen,
  bei Codex auch Befehle, die es selbst als harmlos einstuft (`agents/program-hooks.ts`). Er gilt nur für den einen Prozess und
  ändert nichts an der Konfiguration des Nutzers. Ist FORGE nicht erreichbar, wird der Aufruf abgelehnt. Nimmt ein Programm den
  Hook nicht an, läuft die Session ohne ihn, und der Chat sagt das; vor Änderungen und Befehlen fragt das Programm weiter. Codex
  bekommt außerdem jedes Mal gesagt, dass du freigibst und kein Modell an deiner Stelle (`approvalsReviewer`).
- **Die Programme aktualisieren sich selbst, deshalb achtet FORGE darauf, dass sie weiter fragen** (`verify` in
  `agents/agent-session.ts`). Eine Änderung oder ein Befehl, den FORGE weder über den Hook noch über eine Rückfrage gesehen hat,
  beendet den Durchlauf, mit der Begründung im Chat. Hat nur der Hook ihn gezeigt und das Programm nicht gefragt, meldet FORGE das
  einmal: Der Grund kann eine im Programm gespeicherte Regel sein. `pnpm providers:contract` prüft dasselbe mit den echten Programmen.
- Im Profil Autonomous, und unter Windows in jedem Profil, hat Codex um freigegebene
  Befehle keine eigene Sandbox, wie Claude Code. Unter Windows verhindert diese Sandbox jeden Befehl, der einen
  weiteren startet (Tests, Builds).
- **Die Werkzeuge von FORGE** bekommen diese Programme über einen MCP-Server in FORGE. Er lauscht nur auf `127.0.0.1` und verlangt
  ein zufälliges Token, das für eine Session gilt. FORGE prüft diese Aufrufe selbst, nach denselben Regeln wie bei Claude Code,
  das Programm muss dafür also nicht fragen.
- **Hooks von Codex** laufen erst, wenn ihrem genauen Wortlaut vertraut wird. Dieses Vertrauen hinterlegt FORGE, wenn du Hooks in
  FORGE speicherst. Wurde eine Datei anderswo geändert, zeigen die Erweiterungen das und warten auf deine Bestätigung.
- **Die Remote-Steuerung von Codex und Antigravity** öffnet diesen Computer für Aufträge aus der ChatGPT- und der Antigravity-App, für
  jeden, der dort mit deinem Konto angemeldet ist. Der Hook vor jedem Aufruf wendet auch hier die
  Sperrliste an, auch wenn das Handy volle Rechte verlangt; ist FORGE nicht erreichbar, wird der Aufruf abgelehnt. Startet der Hook
  selbst nicht, lassen beide Programme den Aufruf durch. ChatGPT sieht alle Codex-Gespräche des Computers und kann neue beginnen; für
  sie gilt die Sperrliste, Profil und Tags eines Projekts gelten nur für Sessions von FORGE. Antigravity fragt auf dem Handy, nach den
  Rechten der Session. Adresse und Token des Hooks liegen im Datenordner von FORGE.
- **Projektregeln:** Codex und Antigravity bekommen die `CLAUDE.md` des Projekts, wenn es keine `AGENTS.md` gibt.
- **Bei Arbeit, die eine Session weitergibt, wirkt die Sperrliste von FORGE nicht im anderen Programm.** Was Antigravity und Codex tun, begrenzt deren
  eigener Schutz, den FORGE für jeden Lauf setzt: Antigravity über Verbotsregeln (`write_file`, `command`, `mcp`,
  `execute_url` beim Lesen; beim Schreiben nur Dateien im Ordner und keine Befehle), Codex über seine Sandbox
  (`read-only` oder `workspace-write`). Die Optionen, die das abschalten, benutzen diese Aufträge nie.
- **Was offen bleibt:** Codex darf auch in `read-only` Dateien außerhalb des Projekts lesen. Antigravity darf in den
  Temp-Ordner des Systems schreiben. Mit den Tags `no-network` und `project-files-only` werden Anbieter gar nicht
  angeboten, weil FORGE beides dort nicht durchsetzen kann.
- **Zurückspulen:** Führt Codex oder Antigravity, hält FORGE vor jedem Durchlauf den Git-Stand fest und stellt die Dateien daraus
  wieder her; ohne Git gibt es dort kein Zurückspulen. Änderungen aus Arbeit, die Claude Code weitergegeben hat, bleiben: Seine
  Sicherungspunkte kennen nur die eigenen.
- **Schlüssel:** `OPENAI_API_KEY`, `CODEX_API_KEY`, `GEMINI_API_KEY` und `GOOGLE_API_KEY` werden aus ihrer Umgebung entfernt,
  damit das Abo gilt und keine API-Kosten entstehen. Die Zugangsdaten der Programme liest FORGE nicht.
- **Bilder** speichert FORGE selbst: nur innerhalb des Projekts (Links eingeschlossen), nie in `.git`, vorhandene Dateien
  ersetzt es nur auf Wunsch.
- Antworten erreichen das führende Programm als Auskunft eines anderen Modells gekennzeichnet, nicht als Anweisung des Nutzers.

## Bekannte Restrisiken

- Repository-eigene `.claude/settings.json` kann Claude-Berechtigungen (`permissions.allow`) erweitern; das ist
  natives Claude-Code-Verhalten. FORGE setzt den Permission-Modus immer explizit, ein `defaultMode` aus dem
  Repo kann also keinen Bypass auslösen. Erlaubnisregeln aus dem Repo prüft FORGE in Phase 1 nicht.
- Der Sidecar läuft mit den Rechten des Nutzers, ebenso die Claude-CLI.

## Ergänzungen (Einrichtung, GitHub, KI-Commit, Usage)

- **Mitgelieferte Werkzeuge** (Node, Git, gh, Python) stammen aus den offiziellen Releases und werden beim Build
  per SHA-256 geprüft, Python per SHA-512 aus dem Katalog von nuget.org (`scripts/prepare-runtime.mjs`). Siehe [ADR 0006](adr/0006-mitgelieferte-laufzeit.de.md).
- **Claude-Code-Installation** aus der App führt den offiziellen Installer von claude.ai aus. Das passiert
  nur auf ausdrücklichen Klick und nur, wenn keine CLI gefunden wird.
- **Claude-Anmeldung:** FORGE startet `claude auth login`, öffnet die Anmeldeseite und reicht den vom
  Nutzer eingefügten Code an die CLI weiter. FORGE speichert den Code nicht.
- **GitHub-Anmeldung:** Device Flow über `gh auth login --web`. gh speichert das Token im
  Windows-Anmeldeinformationsspeicher; FORGE liest es nie (`gh auth status` ohne `--show-token`).
  gh kopiert den Einmal-Code zusätzlich in die Zwischenablage.
- **KI-Commit-Nachricht:** Der Diff der ausgewählten Dateien geht an Claude (gleiche Anmeldung wie
  Sessions, keine Tools, keine Session-Speicherung). Sensible Dateien (`.env`, Schlüssel, Credentials)
  werden ausgelassen, der restliche Diff durchläuft den Secret-Redactor.
- **Usage-Anzeige** nutzt eine als experimentell markierte SDK-Methode. FORGE prüft vor dem Aufruf, ob es
  sie gibt. Fällt sie weg, zeigt die Anzeige „nicht verfügbar“; Sessions sind nicht betroffen. Dasselbe gilt
  für Remote Control. Einmal-Aufrufe der CLI (Prüfung, Befehlsliste, Commit-Nachricht, Usage) brechen nach
  45 Sekunden ab.

## Ergänzungen Phase 2/3

- **Schreibzugriffe auf Claude-Konfiguration** (CLAUDE.md, Skills, Subagenten, Hooks) nur nach Klick auf
  Speichern, atomar (temporäre Datei, dann Umbenennen), mit `.bak` und Konfliktprüfung; Pfade berechnet der
  Sidecar, die UI übergibt keine Pfade. Gelöschte Skills wandern als Ordner nach `<Datenordner>/trash/skills/`,
  gelöschte Subagenten werden zu `<name>.md.bak`.
- **Marketplace-Plugins** installiert und entfernt FORGE nur über `claude plugin install|uninstall --scope user`
  mit geprüfter ID (`name@marketplace`), ohne `-y`: Plugins, die Claude Code vor dem Installieren bestätigen
  lassen will, schlagen mit dessen Meldung fehl. Der Browser weist darauf hin, dass Hooks und MCP-Server eines
  Plugins Befehle ausführen.
- **Max-Stufe (5x/20x)** liest FORGE aus `oauthAccount` in `.claude.json`, nur die Felder `userRateLimitTier`
  und `organizationRateLimitTier`. `.credentials.json` bleibt tabu.
- **Hooks** führen Befehle aus. FORGE prüft nur die Struktur, nicht den Inhalt; ein Hook aus einem
  fremden Repository in `.claude/settings.json` wird von Claude Code selbst ausgeführt (natives Verhalten).
- **Remote Control** gilt global: Eingeschaltet ist jede laufende FORGE-Session (alle Projekte, wie die
  Session-Tabs) ein eigener Eintrag in claude.ai und der Claude-App (dein Konto). Sessions, die danach starten
  oder fortgesetzt werden, kommen automatisch dazu; FORGE startet dafür keine eigene Session. Nachrichten von
  dort laufen durch dieselbe Session: Profil, Freigaben und Sperrliste gelten. Eine beendete Session fällt
  heraus. Ausschalten trennt alle Verbindungen, die Sessions laufen lokal weiter.
- **Automatisches Weitermachen nach dem Nutzungslimit** sendet Nachrichten ohne dich, aber eng begrenzt:
  nur nachdem ein Nutzungslimit einen Durchlauf dieser Session gestoppt hat, nur an diese eine Session und
  immer mit demselben festen Text. Die Session läuft mit ihrem normalen Profil, ihren Freigaben und der
  Sperrliste; es gibt keine Ausnahme und keinen höheren Permission-Modus. Offene Freigaben bleiben offen,
  bis du antwortest. Höchstens drei automatische Fortsetzungen ohne deine Eingabe, dann ist Schluss.
  Eine eigene Nachricht, Stopp, Löschen oder „Nicht automatisch weitermachen“ heben den Plan auf;
  in den Einstellungen lässt sich die Funktion ganz abschalten (Standard: an).
- **Terminal**: nur Shell oder Claude-CLI startbar, kein Netzwerkzugang zum PTY.
- **Testbefehle** laufen mit deinen Rechten im Projektordner.
- **Projekt löschen** mit Ordner oder GitHub-Repository verlangt das Eintippen des Projektnamens. Gesperrt sind
  Laufwerke, das Benutzerverzeichnis, Punkt-Ordner und Standardordner direkt darunter (auch OneDrive), die
  Claude-Konfiguration, Credential-Ordner, AppData, Programme, ProgramData, das Windows-Verzeichnis,
  FORGE-Daten und Ordner mit weiteren Projekten. Gesperrt heißt: der Ordner,
  alles darin und seine übergeordneten Ordner. Sessions, Terminals und Dev-Server des Projekts und seiner Worktrees werden vorher beendet.
  Die GitHub-Berechtigung `delete_repo` fragt FORGE erst an, wenn sie gebraucht wird.
- **Auto-Commit/Auto-Push** commiten nur Dateien aus dem aktuellen Durchlauf, nie sensible Dateien, pushen nie
  auf main/master und nie mit Force. Neue Nachrichten aus FORGE warten, bis Tests und Auto-Commit des letzten
  Durchlaufs fertig sind. Hat sich eine Datei seit dem Ende des Durchlaufs geändert oder hat inzwischen ein
  neuer Durchlauf begonnen (etwa aus der Claude-App), entfällt der Auto-Commit. Der Inhalt der Dateien wird
  nicht auf Schlüssel oder Passwörter geprüft.
