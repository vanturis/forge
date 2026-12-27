import { definePage } from "../types";

export default definePage({
  de: {
    title: "Sperrliste",
    lead: "Sechs Regeln blockieren, was sich nicht rückgängig machen lässt, unabhängig davon, ob die KI sonst nachfragt.",
    keywords: "blockieren verbieten gesperrt policy guard schutz gefährliche befehle",
  },
  en: {
    title: "Blocklist",
    lead: "Six rules block what cannot be undone, whether or not the AI would ask otherwise.",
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
        keywords: "force push ist in forge gesperrt git reset --hard ist in forge gesperrt clean mirror prune erlauben",
        body: [
          {
            head: ["Regel", "Blockiert", "Standard"],
            rows: [
              ["**Force-Push**", "`git push --force`, `-f`, `--force-with-lease`, `+refspec`, `--mirror` und `--prune`", "an"],
              ["**git reset --hard**", "das Verwerfen nicht committeter Änderungen", "an"],
              ["**git clean -f**", "das endgültige Löschen nicht versionierter Dateien", "an"],
            ],
          },
          "Normales Pushen und das Löschen von Branches ist erlaubt. Die Regeln gelten für Befehle der KI. Was du selbst im [Git-Bereich](git) tust, betreffen sie nicht.",
        ],
      },
      en: {
        title: "Git rules",
        keywords: "force push is blocked in forge git reset --hard blocked clean mirror prune allow",
        body: [
          {
            head: ["Rule", "Blocks", "Default"],
            rows: [
              ["**Force push**", "`git push --force`, `-f`, `--force-with-lease`, `+refspec`, `--mirror` and `--prune`", "on"],
              ["**git reset --hard**", "discarding uncommitted changes", "on"],
              ["**git clean -f**", "permanently deleting untracked files", "on"],
            ],
          },
          "Ordinary pushes and deleting branches are allowed. The rules apply to commands of the AI. They do not affect what you do yourself in the [Git tab](git).",
        ],
      },
    },
    {
      id: "file-rules",
      de: {
        title: "Regeln für Dateien und Zugangsdaten",
        keywords: "rm -rf ssh key .ssh .aws passwörter browser schlüsselbund festplatte formatieren suche ist gesperrt zugriff auf zugangsdaten",
        body: [
          {
            head: ["Regel", "Blockiert", "Standard"],
            rows: [
              ["**Wurzel- und Benutzerordner löschen**", "`rm -rf` auf `/`, `~` oder ein Laufwerk, `Remove-Item` und `rd` auf `C:\\` oder deinen Benutzerordner", "an"],
              ["**Datenträger formatieren**", "`format`, `mkfs`, `Format-Volume` und `diskpart`", "an"],
              ["**Zugangsdaten und Browserprofile**", "Lesen, Schreiben und Befehle auf Ordner und Dateien mit Zugangsdaten", "an"],
            ],
          },
          "Dateien außerhalb des Projekts darf die KI ändern, solange es keine Zugangsdaten sind. Soll sie im Projekt bleiben, schalte dort **Dateien nur im Projekt** ein, siehe [Automatik](automation).",
          "Zu den Zugangsdaten zählen in deinem Benutzerordner `.ssh`, `.aws`, `.gnupg`, `.kube`, `.config/gh`, `.docker/config.json`, `.npmrc`, `.netrc`, `.pgpass`, `.git-credentials` und die Anmeldung von Claude Code, dazu Browserprofile und der Anmeldespeicher des Systems.",
          { note: "Sucht die KI über deinen ganzen Benutzerordner, blockiert FORGE auch das, weil die Suche `.ssh` erreichen würde. Nenn ihr einen Unterordner. Eine `.npmrc` im Projekt ist nicht gesperrt." },
        ],
      },
      en: {
        title: "Rules for files and credentials",
        keywords: "rm -rf ssh key .ssh .aws passwords browser keychain format disk search is blocked access to credentials",
        body: [
          {
            head: ["Rule", "Blocks", "Default"],
            rows: [
              ["**Delete root and user folders**", "`rm -rf` on `/`, `~` or a drive, `Remove-Item` and `rd` on `C:\\` or your user folder", "on"],
              ["**Format drives**", "`format`, `mkfs`, `Format-Volume` and `diskpart`", "on"],
              ["**Credentials and browser profiles**", "Reading, writing and commands on folders and files with credentials", "on"],
            ],
          },
          "The AI may change files outside the project as long as they are no credentials. To keep it inside the project, turn on **Files only in the project** there, see [Automation](automation).",
          "Credentials are, in your user folder, `.ssh`, `.aws`, `.gnupg`, `.kube`, `.config/gh`, `.docker/config.json`, `.npmrc`, `.netrc`, `.pgpass`, `.git-credentials` and the sign-in of Claude Code, plus browser profiles and the credential store of the system.",
          { note: "If the AI searches your whole user folder, FORGE blocks that too, because the search would reach `.ssh`. Name a subfolder. An `.npmrc` in the project is not blocked." },
        ],
      },
    },
    {
      id: "switch-rules",
      de: {
        title: "Regeln aus- und einschalten",
        keywords: "sperre aufheben regel deaktivieren erlauben force push erlauben alle einschalten sperrliste bearbeiten einstellungen",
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
          "Alle Regeln sind anfangs an. Ist eine aus, steht oben auf der Seite ein Hinweis, und **Alle einschalten** schaltet sie wieder ein. Eine Regel nur für ein Projekt auszuschalten geht nicht.",
        ],
      },
      en: {
        title: "Switch rules on and off",
        keywords: "unblock disable rule allow force push turn all on edit blocklist settings turn off",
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
          "All rules are on at first. If one is off, a notice appears at the top of the page, and **Turn all on** switches it back on. Switching off a rule for one project only is not possible.",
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
              "The AI works with your user permissions.",
            ],
          },
          "For projects with a higher risk, use the Safe or Balanced [profile](permissions) and lock Autonomous.",
        ],
      },
    },
  ],
});
