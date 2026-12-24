import { definePage } from "../types";

export default definePage({
  de: {
    title: "Erweiterungen",
    lead: "MCP-Server, Hooks, Plugins und Skills einrichten, für jeden Anbieter in einem eigenen Menü.",
    keywords: "extensions mcp plugins skills hooks marketplace addon tools werkzeuge anbinden integration",
  },
  en: {
    title: "Extensions",
    lead: "Set up MCP servers, hooks, plugins and skills, with a menu of its own for each provider.",
    keywords: "mcp plugins skills hooks marketplace addon tools connect integration add-on",
  },
  sections: [
    {
      id: "overview",
      de: {
        title: "Was es gibt und wo du es findest",
        keywords: "erweiterungen öffnen wo unterschied mcp skill plugin hook was ist ein skill was ist mcp übersicht",
        body: [
          "Öffne **Erweiterungen** in der Seitenleiste oder suche mit [[Strg+K]] danach. Claude Code, Codex und Antigravity haben dort je ein eigenes Menü.",
          {
            head: ["Art", "Wozu"],
            rows: [
              ["**MCP Server**", "Geben der KI Werkzeuge für andere Dienste, zum Beispiel eine Datenbank oder ein Ticketsystem."],
              ["**Hooks**", "Befehle, die bei Ereignissen laufen, zum Beispiel Lint nach jeder Dateiänderung."],
              ["**Marketplace** (bei Antigravity **Plugins**)", "Fertige Pakete mit Skills, manche auch mit Agenten, Hooks oder MCP-Servern."],
              ["**Eigene Skills**", "Anleitungen, die die KI bei passenden Aufgaben selbst lädt."],
            ],
          },
          "Ist ein Projekt geöffnet, siehst du auch die Erweiterungen dieses Projekts, sonst nur die globalen. Was du für einen Anbieter einrichtest, gilt nur für ihn. Eine Ausnahme sind Projekt-Skills von Codex und Antigravity.",
          "FORGE schreibt in die Konfiguration des jeweiligen Programms. Alles gilt deshalb auch, wenn du es im Terminal startest.",
        ],
      },
      en: {
        title: "What there is and where to find it",
        keywords: "open extensions where difference mcp skill plugin hook what is a skill what is mcp overview",
        body: [
          "Open **Extensions** in the sidebar or search for it with [[Ctrl+K]]. Claude Code, Codex and Antigravity each have a menu of their own there.",
          {
            head: ["Kind", "What for"],
            rows: [
              ["**MCP servers**", "Give the AI tools for other services, for example a database or a ticket system."],
              ["**Hooks**", "Commands that run on events, for example lint after every file change."],
              ["**Marketplace** (**Plugins** with Antigravity)", "Ready packages with skills, some also with agents, hooks or MCP servers."],
              ["**Own skills**", "Instructions the AI loads by itself for matching tasks."],
            ],
          },
          "If a project is open, you also see the extensions of this project, otherwise only the global ones. What you set up for one provider applies only to that one. Project skills of Codex and Antigravity are an exception.",
          "FORGE writes to the configuration of the program itself. So everything also applies when you start it in the terminal.",
        ],
      },
    },
    {
      id: "add-mcp",
      de: {
        title: "MCP-Server hinzufügen",
        keywords: "mcp server einrichten verbinden stdio http sse npx url umgebungsvariablen env argumente bereich scope lokal projekt global .mcp.json mcp hinzufügen",
        body: [
          {
            steps: [
              "Öffne **Erweiterungen**, wähle den Anbieter und darin **MCP Server**.",
              "Klicke auf **Hinzufügen** und gib einen Namen ein.",
              "Wähle die Art: **Lokaler Befehl (stdio)** für ein Programm auf deinem Rechner oder **HTTP** für eine Adresse. Claude Code kennt auch **SSE**.",
              "Trage den Befehl mit Argumenten oder die URL ein. Argumente mit Leerzeichen gehören in Anführungszeichen.",
              "Trage Umgebungsvariablen ein, wenn der Server welche braucht, eine pro Zeile als `NAME=wert`.",
              "Klicke auf **Hinzufügen**. **Prüfen** fragt den Status aller Server ab.",
            ],
          },
          "Bei Claude Code wählst du den Bereich. Server für Codex und Antigravity gelten immer in allen Projekten.",
          {
            head: ["Bereich", "Gilt für"],
            rows: [
              ["**Lokal**", "Nur dieses Projekt, nur für dich"],
              ["**Projekt**", "Steht in `.mcp.json` und wird mit dem Projekt geteilt"],
              ["**Global**", "Alle Projekte"],
            ],
          },
        ],
      },
      en: {
        title: "Add an MCP server",
        keywords: "set up mcp server connect stdio http sse npx url environment variables env arguments scope local project global .mcp.json add mcp",
        body: [
          {
            steps: [
              "Open **Extensions**, choose the provider and in it **MCP servers**.",
              "Click **Add** and enter a name.",
              "Choose the type: **Local command (stdio)** for a program on your computer or **HTTP** for an address. Claude Code also knows **SSE**.",
              "Enter the command with arguments or the URL. Arguments with spaces go in quotes.",
              "Enter environment variables if the server needs any, one per line as `NAME=value`.",
              "Click **Add**. **Check** queries the status of all servers.",
            ],
          },
          "With Claude Code you choose the scope. Servers for Codex and Antigravity always apply in all projects.",
          {
            head: ["Scope", "Applies to"],
            rows: [
              ["**Local**", "This project only, just for you"],
              ["**Project**", "Is in `.mcp.json` and shared with the project"],
              ["**Global**", "All projects"],
            ],
          },
        ],
      },
    },
    {
      id: "mcp-auth",
      de: {
        title: "Bei MCP-Servern anmelden",
        keywords: "anmeldung nötig oauth bearer token api key header mcp login authorization x-api-key client id client secret callback port redirect anmeldung abgelaufen needs auth 401",
        body: [
          "Bei einem Server mit HTTP oder SSE legst du unter **Anmeldung** fest, wie er dich erkennt:",
          {
            head: ["Auswahl", "Wann"],
            rows: [
              ["**Keine**", "Der Server braucht keine Anmeldung oder meldet dich über den Browser an."],
              ["**Bearer-Token**", "Du hast ein Token. FORGE setzt den Header `Authorization: Bearer …`."],
              ["**API-Schlüssel im Header**", "Der Server erwartet einen eigenen Header, etwa `X-API-Key`."],
              ["**OAuth-Client**", "Nur Claude Code: Der Dienst gibt dir eine feste Client-ID."],
            ],
          },
          "Zeigt ein Server von Claude Code oder Codex **Anmeldung nötig**, klicke in der Liste auf **Anmelden**. Die Anmeldung öffnet sich im Browser und läuft nach fünf Minuten ab. Dann startest du sie neu. **Abmelden** steht im Menü des Rechtsklicks.",
          "Bei Antigravity gibt es keine Anmeldung im Browser. Nimm dort ein Token oder einen Schlüssel.",
          { warn: "Im Bereich **Projekt** landen Token und Header in `.mcp.json` und damit im Git-Repository. Trage dort einen Platzhalter wie `${MCP_TOKEN}` ein und setze die Variable auf jedem Rechner." },
        ],
      },
      en: {
        title: "Sign in to MCP servers",
        keywords: "sign-in required oauth bearer token api key header mcp login authorization x-api-key client id client secret callback port redirect sign-in expired needs auth 401",
        body: [
          "For a server with HTTP or SSE you decide under **Authentication** how it recognizes you:",
          {
            head: ["Choice", "When"],
            rows: [
              ["**None**", "The server needs no sign-in or signs you in through the browser."],
              ["**Bearer token**", "You have a token. FORGE sets the header `Authorization: Bearer …`."],
              ["**API key in a header**", "The server expects a header of its own, such as `X-API-Key`."],
              ["**OAuth client**", "Claude Code only: the service gives you a fixed client ID."],
            ],
          },
          "If a server of Claude Code or Codex shows **sign-in required**, click **Sign in** in the list. The sign-in opens in the browser and expires after five minutes. Then you start it again. **Sign out** is in the right-click menu.",
          "With Antigravity there is no sign-in in the browser. Use a token or a key there.",
          { warn: "With the scope **Project**, token and headers land in `.mcp.json` and so in the Git repository. Enter a placeholder such as `${MCP_TOKEN}` there and set the variable on every computer." },
        ],
      },
    },
    {
      id: "manage-mcp",
      de: {
        title: "MCP-Server ändern, ausschalten, entfernen",
        keywords: "mcp bearbeiten löschen deaktivieren verbindung fehlgeschlagen wartet auf freigabe freigeben status mcp server geht nicht claude.ai connector plugin server lässt sich nicht bearbeiten",
        body: [
          {
            list: [
              "**Ausschalten:** Der Schalter in der Zeile schaltet einen Server ab, ohne ihn zu löschen.",
              "**Ändern:** Der Stift öffnet die Einstellungen. Ein OAuth-Client-Secret musst du beim Speichern neu eingeben.",
              "**Entfernen:** Der Papierkorb löscht den Eintrag.",
              "**Freigeben:** Ein Server aus der `.mcp.json` eines Projekts startet bei Claude Code erst, wenn du ihn auf diesem Rechner freigibst.",
            ],
          },
          "Server mit der Marke **Plugin** oder **claude.ai** kommen von dort und lassen sich hier nicht bearbeiten.",
          "Steht dort **Verbindung fehlgeschlagen**, halte den Mauszeiger auf den Status: Er zeigt den Grund. Prüfe dann Befehl oder URL, Umgebungsvariablen und Token und klicke auf **Prüfen**.",
          { note: "Codex und Antigravity unterstützen kein SSE. Nimm die HTTP-Adresse des Servers. Sie endet oft auf `/mcp`." },
        ],
      },
      en: {
        title: "Change, switch off, remove MCP servers",
        keywords: "edit mcp delete disable connection failed waiting for approval approve status mcp server does not work claude.ai connector plugin server cannot be edited",
        body: [
          {
            list: [
              "**Switch off:** the switch in the row turns a server off without deleting it.",
              "**Change:** the pencil opens the settings. You have to enter an OAuth client secret again when saving.",
              "**Remove:** the trash can deletes the entry.",
              "**Approve:** with Claude Code, a server from the `.mcp.json` of a project only starts once you approve it on this computer.",
            ],
          },
          "Servers with the mark **Plugin** or **claude.ai** come from there and cannot be edited here.",
          "If it says **connection failed**, hold the mouse pointer over the status: it shows the reason. Then check command or URL, environment variables and token and click **Check**.",
          { note: "Codex and Antigravity do not support SSE. Use the HTTP address of the server. It often ends in `/mcp`." },
        ],
      },
    },
    {
      id: "plugins",
      de: {
        title: "Plugins und Marketplaces",
        keywords: "plugin installieren marketplace hinzufügen skills herunterladen plugin aktualisieren einstellungen deaktivieren entfernen github repository plugin aus claude code übernehmen katalog",
        body: [
          {
            steps: [
              "Öffne **Erweiterungen**, wähle den Anbieter und darin **Marketplace**, bei Antigravity **Plugins**.",
              "Suche nach einem Namen und klicke auf **Installieren**.",
              "Starte eine neue Session. Sie lädt die Skills des Plugins.",
            ],
          },
          {
            head: ["Anbieter", "Woher Plugins kommen"],
            rows: [
              ["Claude Code", "Aus Marketplaces. Weitere fügst du über **Marketplaces** hinzu: als GitHub-Repository, URL oder Pfad. Plugins lassen sich hier auch aktualisieren und einstellen."],
              ["Codex", "Aus der Suche im Katalog von OpenAI, die zehn besten Treffer. Ohne Suche siehst du die installierten."],
              ["Antigravity", "Von einer GitHub-Adresse, als `plugin@marketplace` oder aus einem Ordner. **Aus Claude Code übernehmen** holt deine Plugins von dort."],
            ],
          },
          "Der Schalter in der Zeile deaktiviert ein Plugin. Das gilt für neue Sessions. Laufende behalten ein entferntes Plugin bis zum Neustart.",
          { warn: "Plugins gelten global und können Befehle auf deinem Rechner ausführen. Installiere nur, was du kennst." },
        ],
      },
      en: {
        title: "Plugins and marketplaces",
        keywords: "install plugin add marketplace download skills update plugin settings disable remove github repository take over plugins from claude code catalog",
        body: [
          {
            steps: [
              "Open **Extensions**, choose the provider and in it **Marketplace**, with Antigravity **Plugins**.",
              "Search for a name and click **Install**.",
              "Start a new session. It loads the skills of the plugin.",
            ],
          },
          {
            head: ["Provider", "Where plugins come from"],
            rows: [
              ["Claude Code", "From marketplaces. You add more with **Marketplaces**: as a GitHub repository, URL or path. Plugins can also be updated and configured here."],
              ["Codex", "From the search in OpenAI's catalog, the ten best matches. Without a search you see the installed ones."],
              ["Antigravity", "From a GitHub address, as `plugin@marketplace` or from a folder. **Take over from Claude Code** gets your plugins from there."],
            ],
          },
          "The switch in the row disables a plugin. This applies to new sessions. Running ones keep a removed plugin until they restart.",
          { warn: "Plugins apply globally and can run commands on your computer. Only install what you know." },
        ],
      },
    },
    {
      id: "skills",
      de: {
        title: "Eigene Skills",
        keywords: "skill anlegen schreiben skill.md anleitung wiederkehrende aufgabe ordner .claude/skills .agents/skills skill löschen papierkorb",
        body: [
          {
            steps: [
              "Öffne **Erweiterungen**, wähle den Anbieter und darin **Eigene Skills**.",
              "Klicke auf das Plus (**Skill anlegen**).",
              "Vergib einen Namen aus Kleinbuchstaben, Ziffern und Bindestrichen.",
              "Beschreibe, wann der Skill gilt. Daran erkennt die KI, wann sie ihn laden soll.",
              "Wähle **Global** oder **Projekt** und klicke auf **Anlegen**.",
              "Schreib die Anleitung in den Editor und klicke auf **Speichern**.",
            ],
          },
          {
            head: ["Anbieter", "Global", "Projekt"],
            rows: [
              ["Claude Code", "`~/.claude/skills`", "`.claude/skills`"],
              ["Codex", "`~/.agents/skills`", "`.agents/skills`, gilt auch für Antigravity"],
              ["Antigravity", "`~/.gemini/config/skills`", "`.agents/skills`, gilt auch für Codex"],
            ],
          },
          "Einen gelöschten Skill verschiebt FORGE nach `trash/skills` im Datenordner. Wo der liegt, steht unter **Einstellungen > Diagnose**.",
        ],
      },
      en: {
        title: "Own skills",
        keywords: "create skill write skill.md instructions recurring task folder .claude/skills .agents/skills delete skill trash",
        body: [
          {
            steps: [
              "Open **Extensions**, choose the provider and in it **Own skills**.",
              "Click the plus (**Create skill**).",
              "Give it a name of lowercase letters, digits and hyphens.",
              "Describe when the skill applies. That is how the AI recognizes when to load it.",
              "Choose **Global** or **Project** and click **Create**.",
              "Write the instructions in the editor and click **Save**.",
            ],
          },
          {
            head: ["Provider", "Global", "Project"],
            rows: [
              ["Claude Code", "`~/.claude/skills`", "`.claude/skills`"],
              ["Codex", "`~/.agents/skills`", "`.agents/skills`, also applies to Antigravity"],
              ["Antigravity", "`~/.gemini/config/skills`", "`.agents/skills`, also applies to Codex"],
            ],
          },
          "FORGE moves a deleted skill to `trash/skills` in the data folder. You find its location under **Settings > Diagnostics**.",
        ],
      },
    },
    {
      id: "hooks",
      de: {
        title: "Hooks",
        keywords: "hook einrichten befehl nach dateiänderung lint automatisch formatieren posttooluse pretooluse settings.json hooks.json hook läuft nicht vertrauen codex lässt hook aus ungültiges json",
        body: [
          "Ein Hook führt einen Befehl aus, wenn etwas passiert. Dieses Beispiel für Claude Code startet Lint nach jeder Dateiänderung:",
          { code: "{\n  \"PostToolUse\": [\n    { \"matcher\": \"Write|Edit\", \"hooks\": [{ \"type\": \"command\", \"command\": \"pnpm lint --fix\" }] }\n  ]\n}" },
          {
            steps: [
              "Öffne **Erweiterungen**, wähle den Anbieter und darin **Hooks**.",
              "Wähle den Bereich.",
              "Schreib die Hooks als JSON in den Editor. **Beispiel** darunter zeigt eine Vorlage für den Anbieter.",
              "Klicke auf **Speichern**. FORGE prüft vorher die Struktur.",
            ],
          },
          {
            head: ["Anbieter", "Dateien"],
            rows: [
              ["Claude Code", "`~/.claude/settings.json`, `.claude/settings.json` im Projekt, `.claude/settings.local.json` nur für dich"],
              ["Codex", "`~/.codex/hooks.json`, `.codex/hooks.json` im Projekt"],
              ["Antigravity", "`~/.gemini/config/hooks.json`, `.agents/hooks.json` im Projekt"],
            ],
          },
          {
            list: [
              "**Codex** startet einen Hook erst, wenn du genau dieser Fassung vertraust. Was du in FORGE speicherst, gilt als vertraut. Wurde er woanders geändert, klicke auf **Vertrauen**.",
              "**Antigravity** verlangt für jeden Hook einen Namen. Mit `\"enabled\": false` schaltest du ihn aus.",
            ],
          },
        ],
      },
      en: {
        title: "Hooks",
        keywords: "set up hook command after file change lint format automatically posttooluse pretooluse settings.json hooks.json hook does not run trust codex leaves out hook invalid json",
        body: [
          "A hook runs a command when something happens. This example for Claude Code starts lint after every file change:",
          { code: "{\n  \"PostToolUse\": [\n    { \"matcher\": \"Write|Edit\", \"hooks\": [{ \"type\": \"command\", \"command\": \"pnpm lint --fix\" }] }\n  ]\n}" },
          {
            steps: [
              "Open **Extensions**, choose the provider and in it **Hooks**.",
              "Choose the scope.",
              "Write the hooks as JSON in the editor. **Example** below it shows a sample for the provider.",
              "Click **Save**. FORGE checks the structure first.",
            ],
          },
          {
            head: ["Provider", "Files"],
            rows: [
              ["Claude Code", "`~/.claude/settings.json`, `.claude/settings.json` in the project, `.claude/settings.local.json` only for you"],
              ["Codex", "`~/.codex/hooks.json`, `.codex/hooks.json` in the project"],
              ["Antigravity", "`~/.gemini/config/hooks.json`, `.agents/hooks.json` in the project"],
            ],
          },
          {
            list: [
              "**Codex** only starts a hook once you trust exactly this version of it. What you save in FORGE counts as trusted. If it was changed elsewhere, click **Trust**.",
              "**Antigravity** wants a name for every hook. You switch it off with `\"enabled\": false`.",
            ],
          },
        ],
      },
    },
  ],
});
