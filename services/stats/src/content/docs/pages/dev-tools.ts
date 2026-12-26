import { definePage } from "../types";

export default definePage({
  de: {
    title: "Dev-Tools",
    lead: "Dev-Server, Test-Umgebung und eine lokale PostgreSQL-Datenbank je Projekt, die du und die KI starten könnt.",
    keywords: "dev tools dev-server entwicklungsserver datenbank umgebungsvariablen lokal",
  },
  en: {
    title: "Dev tools",
    lead: "A dev server, a test environment and a local PostgreSQL database per project, which you and the AI can start.",
    keywords: "dev tools dev server development server database environment variables local",
  },
  sections: [
    {
      id: "dev-server",
      de: {
        title: "Dev-Server starten",
        keywords: "dev server starten stoppen neu starten localhost web app öffnen pnpm dev npm run dev ausgabe log abgestürzt kein startbefehl port",
        body: [
          {
            steps: [
              "Öffne im Projekt den Bereich **Dev-Tools**. Oben stehen Dev-Server, weitere Prozesse, Test-.env und Test-Datenbank mit ihrem Stand. Wähle **Dev-Server**.",
              "Prüfe den Startbefehl über der Ausgabe, hinter dem `$`. Bleibt das Feld leer, erkennt FORGE ihn selbst: aus `package.json`, Deno, Make, Just, PHP, Ruby, Python, Go, Rust, .NET, Java, Elixir, Hugo oder Docker Compose. Jeder andere Befehl geht auch.",
              "Klicke auf **Starten**. Sobald der Server seine Adresse ausgibt, steht sie über der Ausgabe. Ein Klick öffnet sie im Browser.",
            ],
          },
          "**An die KI** übernimmt die letzten 80 Zeilen der Ausgabe in deine Nachricht. Schreib dazu, was die KI prüfen soll.",
          "Die Ausgabe findest du auch in der unteren Leiste unter **Dev-Server**. Schließt du FORGE, enden die Dev-Server.",
          "Solange er läuft, steht er in jedem Bereich oben in der Projektleiste, mit grünem Punkt und Port. Ein Klick darauf öffnet ihn im Browser, startet ihn neu oder stoppt ihn. Rot heißt abgestürzt.",
          { note: "Findet FORGE keinen Befehl, bleibt **Starten** gesperrt. Trag ihn dann selbst ein, zum Beispiel `python manage.py runserver`." },
        ],
      },
      en: {
        title: "Start the dev server",
        keywords: "start stop restart dev server localhost open web app pnpm dev npm run dev output log crashed no start command port",
        body: [
          {
            steps: [
              "Open the **Dev tools** area in the project. At the top are dev server, further processes, test .env and test database with their state. Choose **Dev server**.",
              "Check the start command above the output, after the `$`. If the field stays empty, FORGE finds it itself: from `package.json`, Deno, Make, Just, PHP, Ruby, Python, Go, Rust, .NET, Java, Elixir, Hugo or Docker Compose. Any other command works, too.",
              "Click **Start**. As soon as the server prints its address, it is shown above the output. A click opens it in the browser.",
            ],
          },
          "**To the AI** puts the last 80 lines of output into your message. Add what the AI should check.",
          "You also find the output in the bottom panel under **Dev server**. The dev servers end when you close FORGE.",
          "While it runs, it is shown in the project bar at the top in every area, with a green dot and its port. A click opens it in the browser, restarts or stops it. Red means it crashed.",
          { note: "If FORGE finds no command, **Start** stays disabled. Enter one yourself, for example `python manage.py runserver`." },
        ],
      },
    },
    {
      id: "processes",
      de: {
        title: "Weitere Prozesse",
        keywords: "mehrere server api worker queue watcher redis docker compose mailpit microservice monorepo zweiter prozess dienst parallel starten",
        body: [
          "Braucht dein Projekt mehr als einen Server, legst du unter **Dev-Tools > Weitere Prozesse** an, was noch laufen soll: eine API, einen Worker, eine Queue oder Redis in Docker. Jeder Befehl geht, in jeder Sprache.",
          {
            steps: [
              "Klicke auf **Prozess hinzufügen** und gib Name und Befehl ein, zum Beispiel `php artisan queue:work`.",
              "Trag bei Bedarf einen Unterordner wie `apps/api`, eigene Variablen oder eine feste Adresse ein.",
              "Schalte **Startet und endet mit dem Dev-Server** ein, wenn er immer dabei sein soll.",
            ],
          },
          "Jeder Prozess hat seine eigene Ausgabe. Er bekommt die Variablen aus der Test-.env und die Adresse der Test-Datenbank, solange sie läuft. Agenten starten eigene Exemplare in ihrem Ordner, mit denselben Ports.",
        ],
      },
      en: {
        title: "Further processes",
        keywords: "several servers api worker queue watcher redis docker compose mailpit microservice monorepo second process service start in parallel",
        body: [
          "If your project needs more than one server, add what else should run under **Dev tools > Further processes**: an API, a worker, a queue or Redis in Docker. Any command works, in any language.",
          {
            steps: [
              "Click **Add process** and enter name and command, for example `php artisan queue:work`.",
              "If needed, enter a subfolder like `apps/api`, variables of its own or a fixed address.",
              "Switch on **Starts and stops with the dev server** if it should always be there.",
            ],
          },
          "Every process has its own output. It gets the variables from the test .env and the address of the test database while that runs. Agents start their own copies in their folder, with the same ports.",
        ],
      },
    },
    {
      id: "test-env",
      de: {
        title: "Umgebungsvariablen (Test-.env)",
        keywords: "env datei .env variablen setzen umgebungsvariablen api key geheimnis secret für tests aus datei übernehmen wo gespeichert",
        body: [
          "Unter **Dev-Tools > Test-.env** trägst du Variablen für Dev-Server und Tests ein, eine pro Zeile:",
          { code: "API_URL=http://localhost:4000\nSTRIPE_KEY=sk_test_..." },
          "**Aus Datei** übernimmt eine vorhandene `.env`-Datei aus dem Projektordner. Prüfe danach die Werte: Für Tests gehören oft eigene Schlüssel und Adressen hinein.",
          {
            list: [
              "Die Variablen bleiben in FORGE und landen nie im Projektordner oder im Git.",
              "Die KI bekommt in FORGE nur die Namen zu sehen, nicht die Werte.",
              "Next.js, Vite und dotenv lassen diese Werte vor gleichnamigen Einträgen aus den `.env`-Dateien des Projekts gelten.",
            ],
          },
          "Der Schalter an der Kachel **Test-.env** stellt alles ab, ohne die Variablen zu löschen. Änderungen gelten ab dem nächsten Start des Dev-Servers.",
        ],
      },
      en: {
        title: "Environment variables (test .env)",
        keywords: "env file .env set variables environment api key secret for tests import from file where stored",
        body: [
          "Under **Dev tools > Test .env** you enter variables for dev server and tests, one per line:",
          { code: "API_URL=http://localhost:4000\nSTRIPE_KEY=sk_test_..." },
          "**From file** imports an existing `.env` file from the project folder. Check the values afterwards: tests often need their own keys and addresses.",
          {
            list: [
              "The variables stay in FORGE and never end up in the project folder or in Git.",
              "In FORGE the AI only gets to see the names, not the values.",
              "Next.js, Vite and dotenv give these values precedence over entries of the same name in the project's `.env` files.",
            ],
          },
          "The switch on the **Test .env** tile turns everything off without deleting the variables. Changes apply from the next start of the dev server.",
        ],
      },
    },
    {
      id: "test-database",
      de: {
        title: "Test-Datenbank",
        keywords: "postgresql postgres datenbank lokal starten database_url verbindung ohne docker test datenbank passwort port 54330 verbindungs-url",
        body: [
          "FORGE startet auf Wunsch ein eigenes PostgreSQL für das Projekt. Docker brauchst du nicht. Erreichbar ist es nur auf deinem Rechner.",
          {
            steps: [
              "Öffne **Dev-Tools > Test-Datenbank** und klicke auf **Starten**.",
              "Beim ersten Mal lädt FORGE PostgreSQL herunter, rund 38 MB, und prüft die Prüfsumme.",
              "Kopiere bei Bedarf die **Verbindungs-URL**. Dev-Server und Testbefehl bekommen sie automatisch.",
            ],
          },
          {
            head: ["Einstellung", "Bedeutung"],
            rows: [
              ["**Port**", "Ab 54330 aufwärts, je Projekt ein eigener. Gilt ab dem nächsten Start."],
              ["**Datenbank**", "Der Name. FORGE legt sie beim nächsten Start an, falls es sie noch nicht gibt."],
              ["**Übergeben als**", "Name der Umgebungsvariable mit der Verbindungs-URL, Standard `DATABASE_URL`. Leer: wird nicht übergeben."],
              ["**Mit dem Dev-Server starten**", "Startet die Datenbank vor dem Dev-Server. Standardmäßig aus."],
            ],
          },
          "Die Daten bleiben bis zum Zurücksetzen erhalten.",
          { warn: "**Zurücksetzen …** löscht alle Tabellen und Daten. Der nächste Start legt eine leere Datenbank an." },
        ],
      },
      en: {
        title: "Test database",
        keywords: "postgresql postgres database local start database_url connection without docker test database password port 54330 connection url",
        body: [
          "On request FORGE starts a PostgreSQL of its own for the project. You do not need Docker. It is reachable only on your computer.",
          {
            steps: [
              "Open **Dev tools > Test database** and click **Start**.",
              "The first time, FORGE downloads PostgreSQL, about 38 MB, and verifies the checksum.",
              "Copy the **Connection URL** if you need it. Dev server and test command get it automatically.",
            ],
          },
          {
            head: ["Setting", "Meaning"],
            rows: [
              ["**Port**", "From 54330 upwards, one per project. Applies from the next start."],
              ["**Database**", "The name. FORGE creates it on the next start if it does not exist yet."],
              ["**Passed as**", "Name of the environment variable with the connection URL, `DATABASE_URL` by default. Empty: not passed."],
              ["**Start with the dev server**", "Starts the database before the dev server. Off by default."],
            ],
          },
          "The data stays until you reset it.",
          { warn: "**Reset …** deletes all tables and data. The next start creates an empty database." },
        ],
      },
    },
    {
      id: "commands",
      de: {
        title: "Befehle im Repository (.forge/project.json)",
        keywords: "project.json testbefehl dev befehl teilen team gemeinsam einchecken testcommand devcommand kein gültiges json",
        body: [
          "Startbefehl und **Testbefehl** gehören zum Code. FORGE speichert sie in `.forge/project.json`. Committest du die Datei, gelten sie für alle, die am Projekt arbeiten.",
          { code: "{\n  \"testCommand\": \"pnpm test\",\n  \"devCommand\": \"pnpm dev\"\n}" },
          "Den Testbefehl stellst du unter **Projekt-Einstellungen > Allgemein > Befehle** ein. Beim Hinzufügen eines Projekts erkennt FORGE ihn selbst, zum Beispiel aus `package.json`, `Cargo.toml`, `go.mod` oder `pyproject.toml`. Er läuft mit [Automatisch testen](automation).",
          "Ein Wert in der Datei geht dem auf deinem Rechner vor. Meldet FORGE, dass die Datei kein gültiges JSON ist, repariere sie zuerst. Bis dahin gelten die lokalen Werte.",
          "Test-.env und die Einstellungen der Datenbank stehen nicht in der Datei, sie bleiben in FORGE.",
        ],
      },
      en: {
        title: "Commands in the repository (.forge/project.json)",
        keywords: "project.json test command dev command share team check in testcommand devcommand not valid json",
        body: [
          "The start command and the **Test command** belong to the code. FORGE stores them in `.forge/project.json`. If you commit the file, they apply to everyone working on the project.",
          { code: "{\n  \"testCommand\": \"pnpm test\",\n  \"devCommand\": \"pnpm dev\"\n}" },
          "You set the test command under **Project settings > General > Commands**. When you add a project, FORGE detects it by itself, for example from `package.json`, `Cargo.toml`, `go.mod` or `pyproject.toml`. It runs with [Test automatically](automation).",
          "A value in the file wins over the one on your computer. If FORGE says the file is not valid JSON, fix it first. Until then the local values apply.",
          "The test .env and the settings of the database are not in the file, they stay in FORGE.",
        ],
      },
    },
    {
      id: "ai",
      de: {
        title: "Was die KI damit macht",
        keywords: "ki startet dev server selbst claude dev_environment dev_control dev_settings variablen eintragen datenbank zurücksetzen ki test produktionsdatenbank",
        body: [
          "Jede Session kann den Stand abfragen: Dev-Server, Adresse, letzte Ausgabe, Verbindung zur Test-Datenbank und die Namen der Variablen. Sie kann Dev-Server und Datenbank auch starten, stoppen und neu starten und die Datenbank leeren. Das geht mit Claude Code, Codex und Antigravity.",
          "Fehlen Variablen, trägt die KI Testwerte in die Test-.env ein oder übernimmt eine `.env`-Datei des Projekts. Auch Startbefehl, Testbefehl, Datenbank und weitere Prozesse richtet sie selbst ein. Für ihre Befehle gilt die [Sperrliste](blocklist) wie im Terminal.",
          "Will die KI den Dev-Server selbst im Terminal starten, hält FORGE sie einmal an und verweist auf den eigenen. So läuft nichts doppelt, und du siehst die Ausgabe. Braucht sie wirklich einen zweiten Server, geht das beim nächsten Versuch.",
          { code: "Starte den Dev-Server, führ die Migrationen auf der Test-Datenbank aus und prüf die Startseite." },
          "Läuft der Dev-Server, kann die KI die Seite ansehen. Siehe [Vorschau](preview).",
        ],
      },
      en: {
        title: "What the AI does with it",
        keywords: "ai starts dev server itself claude dev_environment dev_control dev_settings enter variables reset database ai test production database",
        body: [
          "Every session can ask for the state: dev server, address, latest output, connection to the test database and the names of the variables. It can also start, stop and restart dev server and database, and empty the database. This works with Claude Code, Codex and Antigravity.",
          "If variables are missing, the AI enters test values into the test .env or takes over a `.env` file of the project. It also sets up the start command, test command, database and further processes itself. The [blocklist](blocklist) applies to its commands as in the shell.",
          "If the AI is about to start the dev server itself in the shell, FORGE stops it once and points to its own. Nothing runs twice that way, and you see the output. If it really needs a second server, the next attempt goes through.",
          { code: "Start the dev server, run the migrations on the test database and check the start page." },
          "While the dev server runs, the AI can look at the page. See [Preview](preview).",
        ],
      },
    },
    {
      id: "agents",
      de: {
        title: "Dev-Tools der Agenten",
        keywords: "agent worktree eigener port eigene datenbank kopie dev server agent 4100 mehrere dev server gleichzeitig",
        body: [
          "Jeder [parallele Agent](agents) hat einen eigenen Dev-Server mit eigenem Port und eine eigene Test-Datenbank. So stören sich mehrere Agenten nicht.",
          "Die Datenbank beginnt als Kopie der Projektdaten, sofern die Datenbank des Projekts gerade nicht läuft. Sie wird mit dem Agenten gelöscht. Test-.env und Einstellungen gelten für das ganze Projekt.",
        ],
      },
      en: {
        title: "Dev tools of agents",
        keywords: "agent worktree own port own database copy dev server agent 4100 several dev servers at once",
        body: [
          "Every [parallel agent](agents) has its own dev server on its own port and its own test database. This way several agents do not get in each other's way.",
          "The database starts as a copy of the project's data, provided the project's database is not running at that moment. It is deleted with the agent. The test .env and the settings apply to the whole project.",
        ],
      },
    },
  ],
});
