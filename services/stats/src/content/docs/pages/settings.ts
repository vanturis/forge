import { definePage } from "../types";

export default definePage({
  de: {
    title: "Alle Einstellungen",
    lead: "Jede Einstellung von FORGE mit ihrer Wirkung und ihrem Standard, geordnet wie im Fenster Einstellungen.",
    keywords: "einstellungen optionen konfiguration referenz settings standardwerte",
  },
  en: {
    title: "All settings",
    lead: "Every FORGE setting with its effect and default, in the order of the settings window.",
    keywords: "settings options configuration reference preferences defaults einstellungen",
  },
  sections: [
    {
      id: "find",
      de: {
        title: "Einstellungen finden",
        keywords: "wo sind die einstellungen öffnen suchen einstellung nicht gefunden projekteinstellungen unterschied",
        body: [
          "Tippe im Fenster **Einstellungen** in das Feld **Einstellung suchen**, zum Beispiel „Ton“ oder „Limit“. Schalter lassen sich gleich in den Treffern umlegen. Auch [[Strg+K]] findet jede Einstellung.",
          "Änderungen speichert FORGE sofort. Was nur ein Projekt betrifft, steht in dessen Reiter **Einstellungen**, siehe [Projekte](projects).",
        ],
      },
      en: {
        title: "Find a setting",
        keywords: "where are the settings open search setting not found project settings difference",
        body: [
          "In the **Settings** window, type into the field **Search settings**, for example “sound” or “limit”. Switches can be flipped right in the results. [[Ctrl+K]] finds every setting too.",
          "FORGE saves changes right away. What concerns only one project is in its **Settings** tab, see [Projects](projects).",
        ],
      },
    },
    {
      id: "general",
      de: {
        title: "Allgemein",
        keywords: "sprache ändern englisch deutsch ordner für neue projekte enter sendet strg enter bilder im chat vordergrund immer oben beim schließen pushen",
        body: [
          {
            head: ["Einstellung", "Wirkung", "Standard"],
            rows: [
              ["**Sprache**", "Deutsch oder Englisch für Oberfläche, Meldungen und Telefon. FORGE lädt seine Fenster neu, laufende Sessions arbeiten weiter.", "Wahl beim ersten Start"],
              ["**Ordner für neue Projekte**", "Hier legt FORGE neue und geklonte Projekte an.", "nicht gesetzt"],
              ["**Enter sendet**", "An: [[Enter]] sendet, [[Umschalt+Enter]] macht eine neue Zeile. Aus: [[Strg+Enter]] sendet.", "an"],
              ["**Bilder direkt im Chat anzeigen**", "Bilder, die die KI liest, erscheinen gleich im Chat. Aus: erst auf Klick.", "an"],
              ["**Im Vordergrund bleiben**", "Das Hauptfenster bleibt über anderen Programmen. Chat-Fenster heftest du einzeln an.", "aus"],
              ["**Beim Schließen nach Ungepushtem fragen**", "FORGE bietet beim Schließen an, offene Änderungen zu committen und zu pushen.", "an"],
            ],
          },
        ],
      },
      en: {
        title: "General",
        keywords: "change language english german folder for new projects enter sends ctrl enter images in chat always on top push when closing",
        body: [
          {
            head: ["Setting", "Effect", "Default"],
            rows: [
              ["**Language**", "German or English for the interface, messages and phone. FORGE reloads its windows, running sessions keep working.", "chosen on first start"],
              ["**Folder for new projects**", "FORGE creates new and cloned projects here.", "not set"],
              ["**Enter sends**", "On: [[Enter]] sends, [[Shift+Enter]] inserts a new line. Off: [[Ctrl+Enter]] sends.", "on"],
              ["**Show images right in the chat**", "Images the AI reads appear right in the chat. Off: only on click.", "on"],
              ["**Stay on top**", "The main window stays above other programs. Pin chat windows one by one.", "off"],
              ["**Ask about unpushed work when closing**", "When closing, FORGE offers to commit and push open changes.", "on"],
            ],
          },
        ],
      },
    },
    {
      id: "design",
      de: {
        title: "Design",
        keywords: "farbschema farben ändern dark mode transparenz fenster durchsichtig hintergrund theme",
        body: [
          {
            head: ["Einstellung", "Wirkung", "Standard"],
            rows: [
              ["**Farbschema**", "Neun fertige Schemata und eigene. Gilt für alle Fenster.", "FORGE"],
              ["**Transparenz**", "Der Desktop scheint weichgezeichnet durch: **Aus**, **Leicht**, **Mittel** oder **Stark**. Nur wo das System es unterstützt.", "Mittel"],
            ],
          },
          "Wie du ein eigenes Schema anlegst, steht unter [Design](design).",
        ],
      },
      en: {
        title: "Design",
        keywords: "color scheme change colors dark mode transparency window see-through background theme",
        body: [
          {
            head: ["Setting", "Effect", "Default"],
            rows: [
              ["**Color scheme**", "Nine ready-made schemes and your own. Applies to all windows.", "FORGE"],
              ["**Transparency**", "The desktop shows through blurred: **Off**, **Light**, **Medium** or **Strong**. Only where the system supports it.", "Medium"],
            ],
          },
          "How to create your own scheme is described under [Design](design).",
        ],
      },
    },
    {
      id: "notifications",
      de: {
        title: "Hinweise und Töne",
        keywords: "benachrichtigung ausschalten ton stumm klick geräusche windows meldung lautlos",
        body: [
          {
            head: ["Einstellung", "Wirkung", "Standard"],
            rows: [
              ["**Windows-Benachrichtigungen** (macOS: **Mitteilungen**, Linux: **Desktop-Benachrichtigungen**)", "Meldung, wenn die KI fertig ist, dich braucht oder ein Fehler auftritt. Ein Klick öffnet die Session.", "an"],
              ["**Töne**", "Signal bei fertig, Freigabe und Fehler. Die drei Knöpfe daneben spielen sie vor.", "an"],
              ["**Töne der Oberfläche**", "Leise Klicks beim Wechseln von Ansichten und beim Senden.", "an"],
            ],
          },
          "Mehr dazu unter [Benachrichtigungen](notifications).",
        ],
      },
      en: {
        title: "Notices and sounds",
        keywords: "turn off notification sound mute click noises windows message silent",
        body: [
          {
            head: ["Setting", "Effect", "Default"],
            rows: [
              ["**Windows notifications** (macOS: **Notifications**, Linux: **Desktop notifications**)", "A message when the AI is done, needs you or an error occurs. A click opens the session.", "on"],
              ["**Sounds**", "A signal for done, approval and error. The three buttons next to it play them.", "on"],
              ["**Interface sounds**", "Quiet ticks when switching views and sending.", "on"],
            ],
          },
          "More under [Notifications](notifications).",
        ],
      },
    },
    {
      id: "providers",
      de: {
        title: "Anbieter",
        keywords: "standardmodell ändern effort aufwand denkaufwand subagenten claude pfad cli führt neue sessions codex antigravity einschalten konto wechseln abmelden",
        body: [
          {
            head: ["Einstellung", "Wirkung", "Standard"],
            rows: [
              ["**Führt neue Sessions**", "Welches Programm neue Sessions führt.", "Claude Code"],
              ["**Schreibt kurze Texte**", "Wer Commit-Nachrichten, Titel, Zusammenfassungen und Vorschläge schreibt.", "Automatisch: Claude Code, sonst wer angemeldet ist"],
            ],
          },
          "Der Pfeil an jeder Karte klappt die Einstellungen des Programms auf:",
          {
            head: ["Einstellung", "Wirkung", "Standard"],
            rows: [
              ["**Modell**", "Modell für neue Sessions, wenn das Projekt kein eigenes hat.", "Claude Code: Opus, sonst Wahl des Anbieters"],
              ["**Aufwand**", "Wie gründlich das Modell nachdenkt. Höher ist genauer, langsamer und verbraucht mehr.", "Claude Code: hoch, sonst Standard des Programms"],
              ["**Denkaufwand der Subagenten**", "Gilt für Subagenten ohne eigene Angabe. Nicht bei Antigravity.", "Claude Code: hoch, sonst Standard des Programms"],
              ["**Pfad zur Claude-CLI**, bei Codex und Antigravity **Programm**", "Nur nötig, wenn FORGE das Programm nicht selbst findet.", "automatisch"],
            ],
          },
          "Jede Karte hat einen Schalter. Eine Anmeldung schaltet den Anbieter ein, einer bleibt immer an. Einrichtung und Unterschiede stehen unter [Anbieter](providers).",
        ],
      },
      en: {
        title: "Providers",
        keywords: "change default model effort thinking subagents claude path cli leads new sessions codex antigravity switch on switch account sign out",
        body: [
          {
            head: ["Setting", "Effect", "Default"],
            rows: [
              ["**Leads new sessions**", "Which program leads new sessions.", "Claude Code"],
              ["**Writes short texts**", "Who writes commit messages, titles, summaries and suggestions.", "Automatic: Claude Code, otherwise whoever is signed in"],
            ],
          },
          "The arrow on each card unfolds the settings of the program:",
          {
            head: ["Setting", "Effect", "Default"],
            rows: [
              ["**Model**", "Model for new sessions, unless the project has its own.", "Claude Code: Opus, otherwise the provider's choice"],
              ["**Effort**", "How thoroughly the model thinks. Higher is more accurate, slower and uses more.", "Claude Code: high, otherwise default of the program"],
              ["**Subagent thinking effort**", "Applies to subagents that name no effort of their own. Not with Antigravity.", "Claude Code: high, otherwise default of the program"],
              ["**Path to the Claude CLI**, with Codex and Antigravity **Program**", "Only needed if FORGE does not find the program itself.", "automatic"],
            ],
          },
          "Every card has a switch. Signing in switches the provider on, one always stays on. Setup and differences are described under [Providers](providers).",
        ],
      },
    },
    {
      id: "sessions",
      de: {
        title: "Sessions",
        keywords: "profil für neue projekte kontextfenster 1m komprimieren leerlauf untätige sessions schließen zeitlimit hintergrund befehl vorschläge vorher nachher bilder",
        body: [
          {
            head: ["Einstellung", "Wirkung", "Standard"],
            rows: [
              ["**Profil für neue Projekte**", "[Rechteprofil](permissions), mit dem neue Projekte beginnen.", "Autonomous"],
              ["**Nächste Nachricht vorschlagen**", "Claude Code schlägt nach einem Durchlauf grau im Eingabefeld etwas vor. [[Tab]] übernimmt es.", "an"],
              ["**Vorher-Nachher-Bilder bei UI-Änderungen**", "Screenshots der Web-App von vor und nach dem Durchlauf, solange der Dev-Server läuft. FORGE löscht sie nach 14 Tagen.", "an"],
              ["**Projektwissen selbst korrigieren**", "FORGE vergleicht Einträge mit dem Code, wenn der sich geändert hat, und [berichtigt](knowledge#outdated) Falsches.", "an"],
              ["**Volles Kontextfenster bei 1M-Modellen**", "Sessions komprimieren erst kurz vor 1 Million Tokens. Verbraucht das Abo schneller.", "an"],
              ["**Lange Sessions im Leerlauf komprimieren**", "Claude Code fasst Gespräche ab 200.000 Tokens nach etwa 54 Minuten Leerlauf zusammen.", "an"],
              ["**Lange Sessions melden**", "Ab dieser Größe schlägt FORGE eine neue Session vor, die das Wissen übernimmt.", "ab 800 Tsd. Tokens"],
              ["**Lange Aufgaben in den Hintergrund**", "Subagenten und MCP-Aufrufe über etwa zwei Minuten laufen im Hintergrund weiter.", "aus"],
              ["**Zeitlimit für Hintergrund-Befehle**", "So lange darf ein Shell-Befehl im Hintergrund laufen, höchstens 2 Stunden.", "30 Minuten"],
              ["**Untätige Sessions schließen nach**", "Beendet nur den Prozess. Die Session läuft mit der nächsten Nachricht weiter.", "1 Stunde"],
            ],
          },
          { note: "Vorschläge, Kontextfenster, Komprimieren im Leerlauf und beide Hintergrund-Einstellungen betreffen Claude Code. Sie wirken ab dem nächsten Start einer Session." },
        ],
      },
      en: {
        title: "Sessions",
        keywords: "profile for new projects context window 1m compact idle close idle sessions time limit background command suggestions before after images",
        body: [
          {
            head: ["Setting", "Effect", "Default"],
            rows: [
              ["**Profile for new projects**", "[Permission profile](permissions) new projects start with.", "Autonomous"],
              ["**Suggest the next message**", "After a turn, Claude Code suggests something in gray in the input field. [[Tab]] takes it over.", "on"],
              ["**Before and after images for UI changes**", "Screenshots of the web app from before and after the run while the dev server is running. FORGE deletes them after 14 days.", "on"],
              ["**Correct project knowledge automatically**", "FORGE compares entries with the code when it has changed and [corrects](knowledge#outdated) what is wrong.", "on"],
              ["**Full context window for 1M models**", "Sessions compact only shortly before 1 million tokens. Uses the plan faster.", "on"],
              ["**Compact long idle sessions**", "Claude Code summarizes conversations of 200,000 tokens or more after about 54 idle minutes.", "on"],
              ["**Report long sessions**", "From this size on, FORGE suggests a new session that carries the knowledge over.", "from 800k tokens"],
              ["**Move long tasks to the background**", "Subagents and MCP calls longer than about two minutes continue in the background.", "off"],
              ["**Time limit for background commands**", "How long a shell command may run in the background, 2 hours at most.", "30 minutes"],
              ["**Close idle sessions after**", "Only ends the process. The session continues with the next message.", "1 hour"],
            ],
          },
          { note: "Suggestions, context window, idle compaction and both background settings concern Claude Code. They take effect the next time a session starts." },
        ],
      },
    },
    {
      id: "usage",
      de: {
        title: "Nutzung",
        keywords: "limit warnung ausschalten automatisch weitermachen nach limit prognose abo reset hinweise nerven",
        body: [
          "Oben stehen Abos, genutzte Limits und die Prognose. Darunter:",
          {
            head: ["Einstellung", "Wirkung", "Standard"],
            rows: [
              ["**Nach Nutzungslimit weitermachen**", "Stoppt das Limit eine Session, macht FORGE nach dem Reset selbst weiter. Höchstens dreimal ohne deine Eingabe und nur, solange FORGE läuft.", "an"],
              ["**Vor dem Nutzungslimit warnen**", "Hinweise im Eingabefeld und Prognosen, bevor das Limit erreicht ist. Aus: FORGE zeigt nur ein erreichtes Limit.", "aus"],
            ],
          },
          "Mehr dazu unter [Nutzung und Limits](usage).",
        ],
      },
      en: {
        title: "Usage",
        keywords: "turn off limit warning continue automatically after limit forecast plan reset notices annoying",
        body: [
          "At the top are plans, used limits and the forecast. Below that:",
          {
            head: ["Setting", "Effect", "Default"],
            rows: [
              ["**Continue after usage limit**", "If the limit stops a session, FORGE continues it after the reset. At most three times without your input and only while FORGE is running.", "on"],
              ["**Warn before the usage limit**", "Notices in the input field and forecasts before the limit is reached. Off: FORGE only shows a reached limit.", "off"],
            ],
          },
          "More under [Usage and limits](usage).",
        ],
      },
    },
    {
      id: "templates-rules",
      de: {
        title: "Vorlagen und globale Regeln",
        keywords: "vorlagen lernen ausschalten claude.md global agents.md regeln für alle projekte prompt vorlage",
        body: [
          {
            head: ["Einstellung", "Wirkung", "Standard"],
            rows: [
              ["**Vorlagen aus wiederkehrenden Nachrichten lernen**", "Ab drei ähnlichen Nachrichten legt FORGE eine Vorlage an, markiert mit **Gelernt**. Haiku liest dafür deine letzten Nachrichten, das zählt auf dein Claude-Abo.", "an"],
              ["**Globale Regeln**", "Text, der in jedem Projekt gilt. Jeder Anbieter liest seine eigene Datei, auch im Terminal.", "leer"],
            ],
          },
          "Anlegen und benutzen: [Vorlagen](templates) und [Regeln](rules).",
        ],
      },
      en: {
        title: "Templates and global rules",
        keywords: "turn off learning templates claude.md global agents.md rules for all projects prompt template",
        body: [
          {
            head: ["Setting", "Effect", "Default"],
            rows: [
              ["**Learn templates from recurring messages**", "From three similar messages on, FORGE creates a template, marked **Learned**. Haiku reads your recent messages for this, which counts towards your Claude subscription.", "on"],
              ["**Global rules**", "Text that applies in every project. Each provider reads its own file, in the terminal too.", "empty"],
            ],
          },
          "Create and use them: [Templates](templates) and [Rules](rules).",
        ],
      },
    },
    {
      id: "safety",
      de: {
        title: "Sperrliste und Backup",
        keywords: "sicherheit befehle blockieren sichern wiederherstellen",
        body: [
          {
            head: ["Seite", "Was du dort tust", "Standard"],
            rows: [
              ["**Sperrliste**", "Elf Regeln einzeln ein- und ausschalten, siehe [Sperrliste](blocklist).", "alle an, außer **Push auf main und master** und **Lokale Branches löschen**"],
              ["**Backup**", "Sichern, als Datei herunterladen und wiederherstellen, siehe [Backup](backup).", "automatisch beim Start"],
            ],
          },
        ],
      },
      en: {
        title: "Blocklist and backup",
        keywords: "safety block commands back up restore",
        body: [
          {
            head: ["Page", "What you do there", "Default"],
            rows: [
              ["**Blocklist**", "Switch eleven rules on and off one by one, see [Blocklist](blocklist).", "all on, except **Push to main and master** and **Delete local branches**"],
              ["**Backup**", "Back up, download as a file and restore, see [Backup](backup).", "automatic at startup"],
            ],
          },
        ],
      },
    },
    {
      id: "github",
      de: {
        title: "GitHub",
        keywords: "github konto anmelden git name email commit autor ändern synchronisieren",
        body: [
          {
            head: ["Einstellung", "Wirkung", "Standard"],
            rows: [
              ["**Konto**", "Anmeldung für private Repositories, Push, Pull Requests und Synchronisierung, siehe [GitHub](github).", "nicht angemeldet"],
              ["**Name und E-Mail für Commits**", "Autor der Commits auf diesem Computer, auch in denen der KI.", "aus deiner Git-Konfiguration"],
              ["**Daten über GitHub synchronisieren**", "Gleicht FORGE mit deinen anderen PCs ab, siehe [Synchronisierung](sync).", "aus"],
              ["**Versionen auf GitHub**", "Frühere Stände der Synchronisierung zurückholen.", "sichtbar bei eingeschalteter Synchronisierung"],
            ],
          },
        ],
      },
      en: {
        title: "GitHub",
        keywords: "github account sign in git name email change commit author sync",
        body: [
          {
            head: ["Setting", "Effect", "Default"],
            rows: [
              ["**Account**", "Sign-in for private repositories, push, pull requests and sync, see [GitHub](github).", "not signed in"],
              ["**Name and email for commits**", "Author of the commits on this computer, including those by the AI.", "from your Git configuration"],
              ["**Sync data through GitHub**", "Keeps FORGE the same on your other PCs, see [Sync](sync).", "off"],
              ["**Versions on GitHub**", "Restore earlier states of the sync.", "visible while sync is on"],
            ],
          },
        ],
      },
    },
    {
      id: "phone",
      de: {
        title: "Telefon",
        keywords: "sip pin nummern anrufer standardwerte telefon einstellungen",
        body: [
          {
            head: ["Einstellung", "Wirkung", "Standard"],
            rows: [
              ["**Telefon**", "Meldet FORGE an deiner Telefonanlage an.", "aus"],
              ["**Port**", "Port der Anlage.", "5060"],
              ["**Wer spricht mit dir**", "**Gemini Live** oder **Claude (Abo)**.", "Gemini Live"],
              ["**Erlaubte Anrufer**", "Nur diese Nummern dürfen anrufen.", "leer, also niemand"],
              ["**FORGE ruft diese Nummern an**", "Nummern für Benachrichtigungen, alle klingeln gleichzeitig.", "leer"],
              ["Anlässe für Anrufe", "Session fertig, Entscheidung nötig, Fehler.", "alle an"],
              ["**PIN zum Steuern verlangen**", "Aufträge erst nach Eingabe der PIN.", "an"],
              ["**Tischtelefon einbinden**", "Tasten und Display eines Yealink-Telefons.", "aus"],
            ],
          },
          "Die Einrichtung Schritt für Schritt steht unter [Telefon](phone).",
        ],
      },
      en: {
        title: "Phone",
        keywords: "sip pin numbers callers defaults phone settings",
        body: [
          {
            head: ["Setting", "Effect", "Default"],
            rows: [
              ["**Phone**", "Registers FORGE with your PBX.", "off"],
              ["**Port**", "Port of the PBX.", "5060"],
              ["**Who talks to you**", "**Gemini Live** or **Claude (subscription)**.", "Gemini Live"],
              ["**Allowed callers**", "Only these numbers may call.", "empty, so nobody"],
              ["**FORGE calls these numbers**", "Numbers for notifications, all ring at the same time.", "empty"],
              ["Reasons for calls", "Session done, decision needed, error.", "all on"],
              ["**Require PIN for control**", "Orders only after the PIN was entered.", "on"],
              ["**Connect desk phone**", "Keys and display of a Yealink phone.", "off"],
            ],
          },
          "The step-by-step setup is described under [Phone](phone).",
        ],
      },
    },
    {
      id: "forge",
      de: {
        title: "Updates, Diagnose und Über FORGE",
        keywords: "automatische updates ausschalten version prüfen entwicklungsversion dev kanal installation prüfen nutzungsstatistik diagnose",
        body: [
          {
            head: ["Einstellung", "Wirkung", "Standard"],
            rows: [
              ["**Automatisch nach Updates suchen**", "Sucht beim Start und alle 30 Minuten. Installiert wird erst auf deinen Klick, siehe [Updates](updates).", "an"],
              ["**Entwicklungsversion**", "Vorabversionen aus dem Branch dev. Nur für Mitglieder des Repositorys.", "aus"],
              ["**Installation** (nur Windows)", "Prüft, ob die mitgelieferten Programme da sind, und installiert sie bei Bedarf neu.", ""],
              ["**Diagnose**", "Zeigt gefundene Programme, Versionen, Anmeldungen und den Datenordner. **Neu prüfen** liest sie neu ein.", ""],
              ["**Anonyme Nutzungsstatistik**", "Unter **Über FORGE**, siehe [Datenschutz](privacy).", "an"],
            ],
          },
        ],
      },
      en: {
        title: "Updates, diagnostics and About FORGE",
        keywords: "turn off automatic updates check version development build dev channel check installation usage statistics diagnostics",
        body: [
          {
            head: ["Setting", "Effect", "Default"],
            rows: [
              ["**Check for updates automatically**", "Checks at startup and every 30 minutes. Nothing is installed until you click, see [Updates](updates).", "on"],
              ["**Development build**", "Pre-releases from the branch dev. Only for members of the repository.", "off"],
              ["**Installation** (Windows only)", "Checks whether the bundled programs are there and reinstalls them if needed.", ""],
              ["**Diagnostics**", "Shows the programs found, versions, sign-ins and the data folder. **Check again** reads them again.", ""],
              ["**Anonymous usage statistics**", "Under **About FORGE**, see [Privacy](privacy).", "on"],
            ],
          },
        ],
      },
    },
  ],
});
