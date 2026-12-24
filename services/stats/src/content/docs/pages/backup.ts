import { definePage } from "../types";

export default definePage({
  de: {
    title: "Backup",
    lead: "FORGE sichert seine Einstellungen beim Start selbst. Du kannst jeden Stand zurückholen oder als Datei mitnehmen.",
    keywords: "sicherung sichern wiederherstellen export import umzug",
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
              ["**Telefon**", "Anlage, Gesprächspartner, Anrufer, PIN und Tischtelefon"],
              ["**Konfiguration der Anbieter**", "Regeln, Hooks, Agenten, Befehle, Skills und MCP-Server von Claude Code, Codex und Antigravity"],
              ["**Git-Name und E-Mail**", "Autor deiner Commits"],
              ["**Vorlagen**", "Prompt-Vorlagen, global und je Projekt"],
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
              ["**Phone**", "PBX, conversation partner, callers, PIN and desk phone"],
              ["**Provider configuration**", "Rules, hooks, agents, commands, skills and MCP servers of Claude Code, Codex and Antigravity"],
              ["**Git name and email**", "The author of your commits"],
              ["**Templates**", "Prompt templates, global and per project"],
            ],
          },
          { warn: "Chat histories, project files and the sign-ins to the providers and GitHub are not included." },
        ],
      },
    },
    {
      id: "create",
      de: {
        title: "Backup anlegen",
        keywords: "jetzt sichern automatisch wann wie oft herunterladen als datei exportieren anzahl",
        body: [
          "Beim Start legt FORGE ein Backup an, wenn sich seit dem letzten etwas geändert hat. Davon bleiben die letzten 40. Von Hand angelegte zählen getrennt, auch davon bleiben 40.",
          {
            steps: [
              "Öffne **Einstellungen > Backup**.",
              "Klicke auf **Jetzt sichern**.",
              "Willst du das Backup außerhalb von FORGE aufbewahren, klicke auf **Als Datei herunterladen**.",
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
              "Open **Settings > Backup**.",
              "Click **Back up now**.",
              "To keep the backup outside of FORGE, click **Download as file**.",
            ],
          },
          { warn: "The file contains your configuration in plain text, including API keys in MCP servers or hooks. Keep it safe like a password." },
        ],
      },
    },
    {
      id: "restore",
      de: {
        title: "Backup wiederherstellen",
        keywords: "zurücksetzen alten stand zurückholen einstellungen verloren rückgängig aus datei importieren restore",
        body: [
          {
            steps: [
              "Öffne **Einstellungen > Backup**.",
              "Klicke beim gewünschten Stand auf **Zurücksetzen** oder wähle **Aus Datei wiederherstellen**.",
              "Wähle, welche Teile zurückgesetzt werden, und klicke auf **Wiederherstellen**.",
            ],
          },
          "Vorher sichert FORGE den aktuellen Stand. Du kannst also wieder zurück. Projekte, Vorlagen, Skills und MCP-Server, die du nach dem Backup angelegt hast, bleiben.",
          {
            list: [
              "Das Telefon startet nach dem Wiederherstellen neu.",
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
              "Open **Settings > Backup**.",
              "Click **Restore** next to the state you want, or choose **Restore from file**.",
              "Select which parts to reset and click **Restore**.",
            ],
          },
          "FORGE first backs up the current state, so you can always go back. Projects, templates, skills and MCP servers you created after the backup stay.",
          {
            list: [
              "The phone restarts after restoring.",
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
        keywords: "umzug neuer pc laptop wechsel übertragen mitnehmen migration telefon passwort funktioniert nicht",
        body: [
          {
            steps: [
              "Lade auf dem alten Rechner ein Backup als Datei herunter.",
              "Installiere FORGE auf dem neuen Rechner und melde dich bei deinen Anbietern und GitHub an.",
              "Wähle dort unter **Einstellungen > Backup** den Knopf **Aus Datei wiederherstellen**.",
              "Klone deine Projekte oder kopiere ihre Ordner. Liegen sie an einem anderen Ort, wähle in der Projektliste **Ordner neu festlegen**.",
            ],
          },
          { note: "Passwörter und API-Schlüssel des Telefons sind an dein Benutzerkonto auf dem alten Rechner gebunden. Trag sie auf dem neuen noch einmal ein." },
          "Nutzt du mehrere Rechner dauerhaft, nimm die [Synchronisierung](sync). Sie überträgt auch die Schlüssel des Telefons.",
        ],
      },
      en: {
        title: "Move to a new computer",
        keywords: "move new pc laptop switch transfer migration phone password does not work",
        body: [
          {
            steps: [
              "Download a backup as a file on the old computer.",
              "Install FORGE on the new computer and sign in to your providers and GitHub.",
              "Choose **Restore from file** there under **Settings > Backup**.",
              "Clone your projects or copy their folders. If they are in a different place, choose **Set folder again** in the project list.",
            ],
          },
          { note: "Passwords and API keys of the phone are tied to your user account on the old computer. Enter them again on the new one." },
          "If you keep using several computers, use [sync](sync). It carries over the phone's keys as well.",
        ],
      },
    },
  ],
});
