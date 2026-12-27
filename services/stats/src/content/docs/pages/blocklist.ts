import { definePage } from "../types";

export default definePage({
  de: {
    title: "Sperrliste",
    lead: "Elf Regeln blockieren gefährliche Befehle, unabhängig davon, ob die KI sonst nachfragt.",
    keywords: "blockieren verbieten gesperrt policy guard schutz gefährliche befehle",
  },
  en: {
    title: "Blocklist",
    lead: "Eleven rules block dangerous commands, whether or not the AI would ask otherwise.",
    keywords: "block forbid denied policy guard protection dangerous commands deny list",
  },
  sections: [
    {
      id: "how-it-works",
      de: {
        title: "So wirkt sie",
        keywords: "von der forge-policy blockiert was passiert wenn blockiert autonomous sperrliste alle anbieter",
        body: [
          "FORGE prüft jeden Werkzeugaufruf, bevor er läuft. Verstößt er gegen eine Regel, wird er abgelehnt. Im Chat steht dann **Von der FORGE-Policy blockiert** mit dem Grund, und die KI erfährt ihn ebenfalls.",
          "Die Regeln gelten für Sessions mit Claude Code, Codex und Antigravity, in allen Projekten und Profilen, auch bei Aufträgen [vom Handy](remote). Eine Freigabe hebt eine Sperre nicht auf.",
          { note: "Bei Arbeit, die eine Session an ein anderes Programm [weitergibt](delegation), wirkt die Sperrliste dort nicht. Codex und Antigravity laufen dann mit ihrem eigenen Schutz, den FORGE für den Auftrag setzt." },
        ],
      },
      en: {
        title: "How it works",
        keywords: "blocked by forge policy what happens when blocked autonomous blocklist all providers",
        body: [
          "FORGE checks every tool call before it runs. If it breaks a rule, it is refused. The chat then shows **Blocked by FORGE policy** with the reason, and the AI learns the reason too.",
          "The rules apply to sessions with Claude Code, Codex and Antigravity, in all projects and profiles, also for orders [from your phone](remote). An approval does not lift a block.",
          { note: "For work that a session [hands to another program](delegation), the blocklist does not apply over there. Codex and Antigravity then run with their own protection, which FORGE sets for the job." },
        ],
      },
    },
    {
      id: "git-rules",
      de: {
        title: "Regeln für Git",
        keywords: "force push ist in forge gesperrt git reset --hard ist in forge gesperrt push main master branch löschen clean mirror prune erlauben",
        body: [
          {
            head: ["Regel", "Blockiert", "Standard"],
            rows: [
              ["**Force-Push**", "`git push --force`, `-f`, `--force-with-lease` und `+refspec`", "an"],
              ["**Push auf main und master**", "Push auf `main` oder `master` und jeden Push, solange einer davon ausgecheckt ist", "aus"],
              ["**Remote-Branches löschen**", "`git push --delete` und `git push origin :branch`", "an"],
              ["**Push mit --mirror oder --prune**", "beide Optionen, weil sie Branches auf dem Remote löschen", "an"],
              ["**git reset --hard**", "das Verwerfen nicht committeter Änderungen", "an"],
              ["**Lokale Branches löschen**", "`git branch -d`, `-D` und `--delete`", "aus"],
              ["**git clean -f**", "das endgültige Löschen nicht versionierter Dateien", "an"],
            ],
          },
          "Die Regeln gelten für Befehle der KI. Was du selbst im [Git-Bereich](git) tust, betreffen sie nicht.",
        ],
      },
      en: {
        title: "Git rules",
        keywords: "force push is blocked in forge git reset --hard blocked push main master delete branch clean mirror prune allow",
        body: [
          {
            head: ["Rule", "Blocks", "Default"],
            rows: [
              ["**Force push**", "`git push --force`, `-f`, `--force-with-lease` and `+refspec`", "on"],
              ["**Push to main and master**", "Push to `main` or `master`, and any push while one of them is checked out", "off"],
              ["**Delete remote branches**", "`git push --delete` and `git push origin :branch`", "on"],
              ["**Push with --mirror or --prune**", "both options, because they delete branches on the remote", "on"],
              ["**git reset --hard**", "discarding uncommitted changes", "on"],
              ["**Delete local branches**", "`git branch -d`, `-D` and `--delete`", "off"],
              ["**git clean -f**", "permanently deleting untracked files", "on"],
            ],
          },
          "The rules apply to commands of the AI. They do not affect what you do yourself in the [Git tab](git).",
        ],
      },
    },
    {
      id: "file-rules",
      de: {
        title: "Regeln für Dateien und Zugangsdaten",
        keywords: "rm -rf ssh key .ssh .aws passwörter browser schlüsselbund festplatte formatieren schreiben außerhalb des projekts suche ist gesperrt zugriff auf zugangsdaten",
        body: [
          {
            head: ["Regel", "Blockiert", "Standard"],
            rows: [
              ["**Schreiben außerhalb des Projekts**", "Schreibende Datei-Werkzeuge außerhalb des Projektordners, in den Profilen Autonomous und Auto. Lesen ist erlaubt.", "an"],
              ["**Wurzel- und Benutzerordner löschen**", "`rm -rf` auf `/`, `~` oder ein Laufwerk, `Remove-Item` und `rd` auf `C:\\` oder deinen Benutzerordner", "an"],
              ["**Datenträger formatieren**", "`format`, `mkfs`, `Format-Volume` und `diskpart`", "an"],
              ["**Zugangsdaten und Browserprofile**", "Lesen, Schreiben und Befehle auf Ordner und Dateien mit Zugangsdaten", "an"],
            ],
          },
          "Zu den Zugangsdaten zählen in deinem Benutzerordner `.ssh`, `.aws`, `.gnupg`, `.kube`, `.config/gh`, `.docker/config.json`, `.npmrc`, `.netrc`, `.pgpass`, `.git-credentials` und die Anmeldung von Claude Code, dazu Browserprofile und der Anmeldespeicher des Systems.",
          { note: "Sucht die KI über deinen ganzen Benutzerordner, blockiert FORGE auch das, weil die Suche `.ssh` erreichen würde. Nenn ihr einen Unterordner. Eine `.npmrc` im Projekt ist nicht gesperrt." },
        ],
      },
      en: {
        title: "Rules for files and credentials",
        keywords: "rm -rf ssh key .ssh .aws passwords browser keychain format disk write outside project search is blocked access to credentials",
        body: [
          {
            head: ["Rule", "Blocks", "Default"],
            rows: [
              ["**Writing outside the project**", "File tools that write outside the project folder, in the Autonomous and Auto profiles. Reading is allowed.", "on"],
              ["**Delete root and user folders**", "`rm -rf` on `/`, `~` or a drive, `Remove-Item` and `rd` on `C:\\` or your user folder", "on"],
              ["**Format drives**", "`format`, `mkfs`, `Format-Volume` and `diskpart`", "on"],
              ["**Credentials and browser profiles**", "Reading, writing and commands on folders and files with credentials", "on"],
            ],
          },
          "Credentials are, in your user folder, `.ssh`, `.aws`, `.gnupg`, `.kube`, `.config/gh`, `.docker/config.json`, `.npmrc`, `.netrc`, `.pgpass`, `.git-credentials` and the sign-in of Claude Code, plus browser profiles and the credential store of the system.",
          { note: "If the AI searches your whole user folder, FORGE blocks that too, because the search would reach `.ssh`. Name a subfolder. An `.npmrc` in the project is not blocked." },
        ],
      },
    },
    {
      id: "switch-rules",
      de: {
        title: "Regeln aus- und einschalten",
        keywords: "sperre aufheben regel deaktivieren erlauben force push erlauben standard wiederherstellen sperrliste bearbeiten einstellungen",
        body: [
          {
            steps: [
              "Öffne **Einstellungen > Sperrliste**.",
              "Schalte die Regel aus oder ein. An heißt: FORGE blockiert.",
              "Die Änderung gilt ab dem nächsten Werkzeugaufruf, für alle Projekte und Profile.",
            ],
          },
          "Schneller geht es im Chat: Unter der blockierten Aktion steht **Regel ausschalten**. Sag der KI danach, dass sie es noch einmal versuchen soll. Mit demselben Knopf schaltest du die Regel wieder ein.",
          { warn: "Eine ausgeschaltete Regel schützt auch in Autonomous nicht mehr. Die KI führt den Befehl dort ohne Rückfrage aus." },
          "Sind mehr Regeln aus als im Standard, steht oben auf der Seite ein Hinweis. **Standard wiederherstellen** setzt alles zurück. Eine Regel nur für ein Projekt auszuschalten geht nicht.",
        ],
      },
      en: {
        title: "Switch rules on and off",
        keywords: "unblock disable rule allow force push restore default edit blocklist settings turn off",
        body: [
          {
            steps: [
              "Open **Settings > Blocklist**.",
              "Switch the rule off or on. On means: FORGE blocks it.",
              "The change applies from the next tool call, for all projects and profiles.",
            ],
          },
          "It is quicker in the chat: under the blocked action there is **Turn off rule**. Then tell the AI to try again. The same button turns the rule back on.",
          { warn: "A rule you switch off no longer protects you in Autonomous either. There the AI runs the command without asking." },
          "If more rules are off than by default, a notice appears at the top of the page. **Restore default** resets everything. Switching off a rule for one project only is not possible.",
        ],
      },
    },
    {
      id: "always-on",
      de: {
        title: "Was sich nicht abschalten lässt",
        keywords: "guard-error permission-mode immer aktiv nicht deaktivierbar",
        body: [
          {
            list: [
              "Werkzeuge, die das Profil oder ein Tag verbietet, zum Beispiel Web-Tools in Safe.",
              "Ein Modus über dem Profil: Wechselt Claude Code von außen in einen Modus mit mehr Rechten, setzt FORGE ihn zurück. Klappt das nicht, beendet FORGE die Session.",
              "Fehler bei der Prüfung: Kann FORGE einen Aufruf nicht prüfen, wird er abgelehnt.",
            ],
          },
        ],
      },
      en: {
        title: "What cannot be switched off",
        keywords: "guard-error permission-mode always active cannot disable",
        body: [
          {
            list: [
              "Tools the profile or a tag forbids, for example web tools in Safe.",
              "A mode above the profile: if Claude Code is switched to a mode with more rights from outside, FORGE sets it back. If that fails, FORGE ends the session.",
              "Errors in the check: if FORGE cannot check a call, it is refused.",
            ],
          },
        ],
      },
    },
    {
      id: "limits",
      de: {
        title: "Grenzen",
        keywords: "sandbox umgehen wie sicher ist forge schutz isolierung container skript",
        body: [
          "Die Sperrliste erkennt Muster in Befehlen. Sie ist eine Leitplanke, keine Sandbox.",
          {
            list: [
              "Führt die KI ein Skript aus, das einen gesperrten Befehl enthält, erkennt FORGE das nicht.",
              "Befehle im Terminal dürfen außerhalb des Projektordners schreiben. Die Schreibsperre gilt nur für die Datei-Werkzeuge.",
              "Die KI arbeitet mit deinen Benutzerrechten.",
            ],
          },
          "Für Projekte mit höherem Risiko nimm das [Profil](permissions) Safe oder Balanced und sperre Autonomous.",
        ],
      },
      en: {
        title: "Limits",
        keywords: "sandbox bypass how safe is forge protection isolation container script",
        body: [
          "The blocklist recognizes patterns in commands. It is a guard rail, not a sandbox.",
          {
            list: [
              "If the AI runs a script that contains a blocked command, FORGE does not notice.",
              "Terminal commands may write outside the project folder. The write block only covers the file tools.",
              "The AI works with your user permissions.",
            ],
          },
          "For projects with a higher risk, use the Safe or Balanced [profile](permissions) and lock Autonomous.",
        ],
      },
    },
  ],
});
