import { definePage } from "../types";

export default definePage({
  de: {
    title: "Datenschutz",
    lead: "Was auf deinem Rechner bleibt, wohin FORGE Verbindungen aufbaut und wie du die Nutzungsstatistik ausschaltest.",
    keywords: "privatsphäre daten dsgvo telemetrie tracking cloud welche daten",
  },
  en: {
    title: "Privacy",
    lead: "What stays on your computer, where FORGE connects to and how to switch off the usage statistics.",
    keywords: "data gdpr telemetry tracking cloud which data datenschutz",
  },
  sections: [
    {
      id: "local-data",
      de: {
        title: "Was auf deinem Rechner bleibt",
        keywords: "wo speichert forge datenordner appdata speicherort pfad datenbank chatverläufe lokal ordner finden",
        body: [
          "Projekte, Chatverläufe und Einstellungen speichert FORGE lokal:",
          {
            head: ["System", "Datenordner"],
            rows: [
              ["Windows", "`%APPDATA%\\forge`"],
              ["macOS", "`~/Library/Application Support/forge`"],
              ["Linux", "`~/.config/forge` oder `$XDG_CONFIG_HOME/forge`"],
            ],
          },
          "Den genauen Pfad zeigt **Einstellungen > Diagnose** unter **Datenordner**.",
          "Ein- und Ausgaben von Werkzeugen prüft FORGE vor dem Speichern auf bekannte Muster von Schlüsseln und Passwörtern und maskiert die Treffer. Unbekannte Formate erkennt es nicht.",
        ],
      },
      en: {
        title: "What stays on your computer",
        keywords: "where does forge store data folder appdata location path database chat history local find folder",
        body: [
          "FORGE stores projects, chat histories and settings locally:",
          {
            head: ["System", "Data folder"],
            rows: [
              ["Windows", "`%APPDATA%\\forge`"],
              ["macOS", "`~/Library/Application Support/forge`"],
              ["Linux", "`~/.config/forge` or `$XDG_CONFIG_HOME/forge`"],
            ],
          },
          "**Settings > Diagnostics** shows the exact path under **Data folder**.",
          "Before saving, FORGE checks tool inputs and outputs for known patterns of keys and passwords and masks what it finds. It does not recognize unknown formats.",
        ],
      },
    },
    {
      id: "ai-providers",
      de: {
        title: "Was an die KI-Anbieter geht",
        keywords: "anthropic openai google code hochladen prompts zugangsdaten api key werden meine dateien gesendet",
        body: [
          "Führt Claude Code eine Session, gehen deine Nachrichten und die gelesenen Projektdateien mit deinem Konto an Anthropic. Bei Codex gehen sie an OpenAI, bei Antigravity an Google. Das gilt auch, wenn einer von ihnen Arbeit aus einer Session bekommt. Codex und Antigravity sind aus, bis du sie einschaltest.",
          "Commit-Nachrichten, Titel, Zusammenfassungen und Vorschläge schreibt ebenfalls ein Anbieter. Welcher, legst du unter **Einstellungen > Anbieter > Schreibt kurze Texte** fest.",
          "FORGE liest die Zugangsdaten dieser Programme nicht. Die Anmeldung speichert das jeweilige Programm selbst. Gesetzte API-Schlüssel wie `ANTHROPIC_API_KEY` oder `OPENAI_API_KEY` gibt FORGE nicht an die Programme weiter, damit dein Abo gilt.",
        ],
      },
      en: {
        title: "What goes to the AI providers",
        keywords: "anthropic openai google upload code prompts credentials api key are my files sent",
        body: [
          "When Claude Code leads a session, your messages and the project files it reads go to Anthropic with your account. With Codex they go to OpenAI, with Antigravity to Google. The same applies when one of them gets work from a session. Codex and Antigravity are off until you switch them on.",
          "Commit messages, titles, summaries and suggestions are also written by a provider. Choose which one under **Settings > Providers > Writes short texts**.",
          "FORGE does not read the credentials of these programs. Each program stores its own sign-in. FORGE does not pass API keys such as `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` on to the programs, so your subscription applies.",
        ],
      },
    },
    {
      id: "connections",
      de: {
        title: "Alle weiteren Verbindungen",
        keywords: "netzwerk firewall proxy domains hosts erlauben welche server npm github downloads.claude.ai",
        body: [
          {
            head: ["Wohin", "Wofür", "Wann"],
            rows: [
              ["GitHub", "Updates von FORGE", "beim Start und alle 30 Minuten, wenn die Suche nach Updates an ist"],
              ["GitHub", "Profilbilder in Commits", "in der Commit-Liste"],
              ["GitHub mit deinem Konto", "Klonen, Push, Pull Requests, [Synchronisierung](sync)", "wenn du sie nutzt"],
              ["`claude.ai`", "Installer von Claude Code", "wenn Claude Code fehlt"],
              ["`downloads.claude.ai`", "Versionsnummer von Claude Code", "beim Start und danach alle sechs Stunden"],
              ["OpenAI, Google", "Updates von Codex und Antigravity durch die Programme selbst", "beim Start, wenn sie installiert sind"],
              ["`registry.npmjs.org`", "PostgreSQL für die [Test-Datenbank](dev-tools)", "einmal, beim ersten Start einer Test-Datenbank"],
              ["Google (Gemini) oder OpenAI", "Gesprächsaudio des [Telefons](phone), mit deinem API-Schlüssel", "nur in Telefonaten"],
              ["Deine Telefonanlage", "SIP-Anmeldung und Audio", "nur bei eingeschaltetem Telefon"],
              ["`forge.vanturis.de`", "Nutzungsstatistik", "alle 5 Minuten, abschaltbar"],
            ],
          },
        ],
      },
      en: {
        title: "All other connections",
        keywords: "network firewall proxy domains hosts allow which servers npm github downloads.claude.ai",
        body: [
          {
            head: ["Where to", "What for", "When"],
            rows: [
              ["GitHub", "FORGE updates", "at startup and every 30 minutes while the update check is on"],
              ["GitHub", "Avatars in commits", "in the commit list"],
              ["GitHub with your account", "Cloning, push, pull requests, [sync](sync)", "when you use them"],
              ["`claude.ai`", "Installer of Claude Code", "when Claude Code is missing"],
              ["`downloads.claude.ai`", "Version number of Claude Code", "at startup and then every six hours"],
              ["OpenAI, Google", "Updates of Codex and Antigravity by the programs themselves", "at startup, if they are installed"],
              ["`registry.npmjs.org`", "PostgreSQL for the [test database](dev-tools)", "once, when a test database first starts"],
              ["Google (Gemini) or OpenAI", "Call audio of the [phone](phone), with your API key", "only during calls"],
              ["Your PBX", "SIP registration and audio", "only while the phone is on"],
              ["`forge.vanturis.de`", "Usage statistics", "every 5 minutes, can be switched off"],
            ],
          },
        ],
      },
    },
    {
      id: "usage-statistics",
      de: {
        title: "Nutzungsstatistik ausschalten",
        keywords: "telemetrie deaktivieren anonyme statistik abschalten senden opt out live stats zahlen ip adresse was wird gesendet",
        body: [
          "Die anonyme Nutzungsstatistik ist standardmäßig an. FORGE weist nach der Einrichtung darauf hin.",
          {
            steps: [
              "Öffne **Einstellungen > Über FORGE**.",
              "Schalte unter **Datenschutz** den Punkt **Anonyme Nutzungsstatistik** aus.",
              "FORGE löscht damit auch die bereits gesendeten Daten beim Dienst.",
            ],
          },
          "Gesendet werden:",
          {
            list: [
              "eine zufällige Kennung der Installation",
              "die Version von FORGE und vom Betriebssystem und die Sprache der Oberfläche",
              "die Art deiner Abos bei Claude und ChatGPT, Tokens je Modell und geschätzte API-Kosten von Claude",
              "die Arbeitszeit der KI und Zählerstände: Durchläufe, Sessions, Werkzeugaufrufe, Commits durch FORGE, Projekte, Agenten, Telefonate und ihre Dauer",
            ],
          },
          "Nicht gesendet werden Inhalte aus Chats oder Dateien, Projektnamen, Pfade und Angaben über deine Konten. IP-Adressen speichert der Dienst nicht. Gegen Missbrauch hält er einen gesalzenen Hash im Arbeitsspeicher, längstens einen Tag.",
          "Die Summen aller Installationen stehen öffentlich unter [Stats](/stats).",
        ],
      },
      en: {
        title: "Switch off the usage statistics",
        keywords: "disable telemetry anonymous statistics turn off send opt out live stats numbers ip address what is sent",
        body: [
          "The anonymous usage statistics are on by default. FORGE points this out after the setup.",
          {
            steps: [
              "Open **Settings > About FORGE**.",
              "Switch off **Anonymous usage statistics** under **Privacy**.",
              "FORGE then also deletes the data already sent to the service.",
            ],
          },
          "What is sent:",
          {
            list: [
              "a random ID of the installation",
              "the version of FORGE and of the operating system, and the interface language",
              "the type of your plans at Claude and ChatGPT, tokens per model and estimated API costs of Claude",
              "the working time of the AI and counters: runs, sessions, tool calls, commits by FORGE, projects, agents, phone calls and their duration",
            ],
          },
          "Not sent are the contents of chats or files, project names, paths and details of your accounts. The service does not store IP addresses. Against abuse it keeps a salted hash in memory, for one day at most.",
          "The totals of all installations are public under [Stats](/stats).",
        ],
      },
    },
    {
      id: "delete-data",
      de: {
        title: "Daten löschen",
        keywords: "alles entfernen löschen verlauf löschen sessions löschen repository forge-data entfernen zurücksetzen",
        body: [
          {
            head: ["Was", "Wie"],
            rows: [
              ["Sessions", "In der Liste **Sessions** auf **Session löschen**. **Alle löschen** entfernt alle auf einmal."],
              ["Projekt", "Projekteinstellungen, **Entfernen**. Damit verschwindet auch die Session-Historie in FORGE. Ordner und GitHub-Repository bleiben, wenn du sie nicht auswählst."],
              ["Statistik", "Nutzungsstatistik ausschalten."],
              ["Synchronisierte Daten", "Synchronisierung ausschalten und das Repository `forge-data` auf GitHub löschen."],
              ["Alles von FORGE", "FORGE beenden und den Datenordner löschen."],
            ],
          },
          { warn: "Mit dem Datenordner sind auch die lokalen [Backups](backup) weg. Lade vorher eines als Datei herunter, wenn du deine Einstellungen behalten willst." },
          "Was Anthropic, OpenAI oder Google speichern, regelst du in deinem Konto dort.",
        ],
      },
      en: {
        title: "Delete data",
        keywords: "remove everything delete history delete sessions repository forge-data remove reset",
        body: [
          {
            head: ["What", "How"],
            rows: [
              ["Sessions", "**Delete session** in the **Sessions** list. **Delete all** removes all of them at once."],
              ["A project", "Project settings, **Remove**. This also removes the session history in FORGE. The folder and the GitHub repository stay unless you select them."],
              ["Statistics", "Switch off the usage statistics."],
              ["Synced data", "Switch off sync and delete the repository `forge-data` on GitHub."],
              ["Everything of FORGE", "Quit FORGE and delete the data folder."],
            ],
          },
          { warn: "Deleting the data folder also removes the local [backups](backup). Download one as a file first if you want to keep your settings." },
          "What Anthropic, OpenAI or Google store is managed in your account there.",
        ],
      },
    },
  ],
});
