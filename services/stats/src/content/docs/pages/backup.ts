import { definePage } from "../types";

export default definePage({
  de: {
    title: "Sicherung",
    lead: "FORGE sichert seine Einstellungen beim Start selbst. Du kannst jeden Stand zurückholen oder als Datei mitnehmen.",
    keywords: "backup sicherung sichern wiederherstellen export import umzug",
  },
  en: {
    title: "Backup",
    lead: "FORGE backs up its settings at startup by itself. You can restore any state or take it with you as a file.",
    keywords: "save restore export import move sicherung",
  },
  sections: [
    {
      id: "contents",
      de: {
        title: "Was drin ist",
        keywords: "inhalt chatverläufe enthalten projekte dateien was wird gesichert was fehlt",
        body: [
          {
            head: ["Teil", "Inhalt"],
            rows: [
              ["**Einstellungen**", "Alle Einstellungen von FORGE"],
              ["**Projekte**", "Projektliste mit Favoriten, Tags, Profil, Modell und Befehlen"],
              ["**Konfiguration der Anbieter**", "Regeln, Hooks, Agenten, Befehle, Skills und MCP-Server von Claude Code, Codex und Antigravity"],
              ["**Git-Name und E-Mail**", "Autor deiner Commits"],
            ],
          },
          { warn: "Nicht enthalten sind Chatverläufe, Projektdateien und die Anmeldungen bei den Anbietern und GitHub." },
        ],
      },
      en: {
        title: "What is in it",
        keywords: "contents chat history included projects files what is saved what is missing",
        body: [
          {
            head: ["Part", "Contents"],
            rows: [
              ["**Settings**", "All FORGE settings"],
              ["**Projects**", "Project list with favorites, tags, profile, model and commands"],
              ["**Provider configuration**", "Rules, hooks, agents, commands, skills and MCP servers of Claude Code, Codex and Antigravity"],
              ["**Git name and email**", "The author of your commits"],
            ],
          },
          { warn: "Chat histories, project files and the sign-ins to the providers and GitHub are not included." },
        ],
      },
    },
    {
      id: "create",
      de: {
        title: "Sicherung anlegen",
        keywords: "jetzt sichern automatisch wann wie oft herunterladen als datei exportieren anzahl",
        body: [
          "Beim Start legt FORGE eine Sicherung an, wenn sich seit der letzten etwas geändert hat. Davon bleiben die letzten 40. Von Hand angelegte zählen getrennt, auch davon bleiben 40.",
          {
            steps: [
              "Öffne **Einstellungen > Sicherung und Sync**.",
              "Klicke auf **Jetzt sichern**.",
              "Willst du die Sicherung an einem anderen Ort aufheben, klicke auf **Datei speichern**.",
            ],
          },
          { warn: "Die Datei enthält deine Konfiguration im Klartext, auch API-Schlüssel aus MCP-Servern oder Hooks. Bewahre sie auf wie ein Passwort." },
        ],
      },
      en: {
        title: "Create a backup",
        keywords: "back up now automatic when how often download as file export number kept",
        body: [
          "At startup, FORGE creates a backup if anything changed since the last one. It keeps the last 40 of these. Backups made by hand count separately, 40 of those stay too.",
          {
            steps: [
              "Open **Settings > Backup and sync**.",
              "Click **Back up now**.",
              "To keep the backup outside of FORGE, click **Save file**.",
            ],
          },
          { warn: "The file contains your configuration in plain text, including API keys in MCP servers or hooks. Keep it safe like a password." },
        ],
      },
    },
    {
      id: "restore",
      de: {
        title: "Früheren Stand zurückholen",
        keywords: "backup wiederherstellen zurücksetzen alten stand zurückholen einstellungen verloren rückgängig aus datei importieren restore",
        body: [
          {
            steps: [
              "Öffne **Einstellungen > Sicherung und Sync**.",
              "Klicke unter **Zu einem früheren Stand zurück** beim gewünschten Stand auf **Zurückholen**. Aus einer Datei geht es weiter oben mit **Aus Datei zurückholen**.",
              "Wähle, welche Teile zurückkommen, und klicke auf **Zurückholen**.",
            ],
          },
          "Vorher sichert FORGE den aktuellen Stand. Du kannst also wieder zurück. Projekte, Skills und MCP-Server, die du danach angelegt hast, bleiben. Ist der [Abgleich](sync) an, stehen in derselben Liste auch die Stände von GitHub.",
          {
            list: [
              "Laufende Sessions übernehmen Einstellungen von Claude Code erst nach einem Neustart der Session.",
              "Fehlt ein Projektordner auf diesem Rechner, steht das Projekt trotzdem wieder in der Liste.",
            ],
          },
        ],
      },
      en: {
        title: "Restore a backup",
        keywords: "reset get old state back settings lost undo import from file wiederherstellen",
        body: [
          {
            steps: [
              "Open **Settings > Backup and sync**.",
              "Under **Go back to an earlier state**, click **Restore** next to the state you want. For a file, use **Restore from file** further up.",
              "Select which parts to reset and click **Restore**.",
            ],
          },
          "FORGE first backs up the current state, so you can always go back. Projects, skills and MCP servers you created afterwards stay. With [sync](sync) turned on, the same list also holds the states on GitHub.",
          {
            list: [
              "Running sessions take over Claude Code settings only after the session restarts.",
              "If a project folder is missing on this computer, the project is still back in the list.",
            ],
          },
        ],
      },
    },
    {
      id: "new-computer",
      de: {
        title: "Auf einen neuen Rechner umziehen",
        keywords: "umzug neuer pc laptop wechsel übertragen mitnehmen migration",
        body: [
          {
            steps: [
              "Speichere auf dem alten Rechner eine Sicherung als Datei.",
              "Installiere FORGE auf dem neuen Rechner und melde dich bei deinen Anbietern und GitHub an.",
              "Wähle dort unter **Einstellungen > Sicherung und Sync** den Knopf **Aus Datei zurückholen**.",
              "Klone deine Projekte oder kopiere ihre Ordner. Liegen sie an einem anderen Ort, wähle in der Projektliste **Ordner neu festlegen**.",
            ],
          },
          "Nutzt du mehrere Rechner dauerhaft, nimm den [Abgleich](sync).",
        ],
      },
      en: {
        title: "Move to a new computer",
        keywords: "move new pc laptop switch transfer migration",
        body: [
          {
            steps: [
              "Save a backup as a file on the old computer.",
              "Install FORGE on the new computer and sign in to your providers and GitHub.",
              "Choose **Restore from file** there under **Settings > Backup and sync**.",
              "Clone your projects or copy their folders. If they are in a different place, choose **Set folder again** in the project list.",
            ],
          },
          "If you keep using several computers, use [sync](sync).",
        ],
      },
    },
  ],
});
