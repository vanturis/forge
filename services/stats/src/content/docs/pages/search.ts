import { definePage } from "../types";

export default definePage({
  de: {
    title: "Suche und Befehlspalette",
    lead: "Mit Strg+K findest und startest du alles in FORGE. Dazu gibt es Suchen im Chat, in Dateien und in den Einstellungen.",
    keywords: "suchen finden command palette wiederfinden spotlight",
  },
  en: {
    title: "Search and command palette",
    lead: "With Ctrl+K you find and start everything in FORGE. There are also searches in the chat, in files and in the settings.",
    keywords: "search find command palette spotlight look up",
  },
  sections: [
    {
      id: "palette",
      de: {
        title: "Befehlspalette",
        keywords: "strg+k strg k cmd+k befehle ausführen aktionen starten global suchen projekt wechseln session öffnen datei öffnen commit finden einstellung umschalten",
        body: [
          {
            steps: [
              "Drück [[Strg+K]] oder klick oben auf das Suchfeld.",
              "Tipp ein, was du suchst. Die Reihenfolge der Wörter ist egal, ein Teil des Wortes reicht.",
              "Wähl mit den Pfeiltasten und drück [[Enter]].",
            ],
          },
          {
            head: ["Gruppe", "Was du findest"],
            rows: [
              ["**Aktionen**", "zum Beispiel neue Session, Push, Dev-Server starten, Branch wechseln, Profil oder Modell wechseln"],
              ["**Einstellungen**", "jede Einstellung. Schalter legst du direkt um."],
              ["**Projekte**", "nach Name, Pfad, Gruppe, Tag oder Technologie"],
              ["**Sessions**", "nach Titel und Projekt, auch archivierte"],
              ["**Erweiterungen**", "MCP-Server, Skills und Plugins"],
              ["**Wissen**, **Dateien**, **Commits**", "aus dem offenen Projekt"],
              ["**In Verläufen**", "Text aus allen Unterhaltungen"],
            ],
          },
          "Ab zwei Zeichen kommen Dateien, Commits und Wissen dazu, ab drei Zeichen die Verläufe. Groß- und Kleinschreibung und Umlautpunkte spielen keine Rolle, „uberblick“ findet „Überblick“.",
          { note: "Dateien und Commits findet die Palette nur im offenen Projekt. Öffne es zuerst, wenn etwas fehlt." },
        ],
      },
      en: {
        title: "Command palette",
        keywords: "ctrl+k ctrl k cmd+k run commands start actions global search switch project open session open file find commit toggle setting",
        body: [
          {
            steps: [
              "Press [[Ctrl+K]] or click the search field at the top.",
              "Type what you are looking for. The order of the words does not matter, part of a word is enough.",
              "Choose with the arrow keys and press [[Enter]].",
            ],
          },
          {
            head: ["Group", "What you find"],
            rows: [
              ["**Actions**", "for example new session, push, start the dev server, switch branch, switch profile or model"],
              ["**Settings**", "every setting. You flip switches right there."],
              ["**Projects**", "by name, path, group, tag or technology"],
              ["**Sessions**", "by title and project, archived ones too"],
              ["**Extensions**", "MCP servers, skills and plugins"],
              ["**Knowledge**, **Files**, **Commits**", "from the open project"],
              ["**In conversations**", "text from all conversations"],
            ],
          },
          "From two characters it includes files, commits and knowledge, from three the conversations. Case and accents do not matter, \"uberblick\" finds \"Überblick\".",
          { note: "The palette finds files and commits only in the open project. Open it first if something is missing." },
        ],
      },
    },
    {
      id: "chat",
      de: {
        title: "Im Chat suchen",
        keywords: "strg+f verlauf durchsuchen alte nachricht finden unterhaltung was hat claude gesagt alle sessions durchsuchen exakte wortfolge text in chat",
        body: [
          "[[Strg+F]] öffnet die Suche im Chat. Sie durchsucht den ganzen gespeicherten Verlauf, nicht nur den sichtbaren Teil.",
          {
            head: ["Suchbereich", "Durchsucht"],
            rows: [
              ["**Session**", "nur diese Session. [[Enter]] springt zum älteren, [[Umschalt+Enter]] zum neueren Treffer."],
              ["**Projekt**", "alle Sessions des Projekts, auch die seiner Agenten. Zeigt eine Liste."],
              ["**Alle**", "alle Sessions aller Projekte. In eigenen Chat-Fenstern nicht verfügbar."],
            ],
          },
          "Die Suche findet Texte, in denen alle Wörter vorkommen, in beliebiger Reihenfolge. Mit **Exakte Wortfolge** muss der Text genau so dastehen. Vorher markierter Text wird als Suchbegriff übernommen.",
        ],
      },
      en: {
        title: "Search in chat",
        keywords: "ctrl+f search history find old message conversation what did claude say search all sessions exact phrase text in chat",
        body: [
          "[[Ctrl+F]] opens the search in the chat. It searches the whole stored history, not only the visible part.",
          {
            head: ["Scope", "Searches"],
            rows: [
              ["**Session**", "only this session. [[Enter]] jumps to the older, [[Shift+Enter]] to the newer match."],
              ["**Project**", "all sessions of the project, including those of its agents. Shows a list."],
              ["**All**", "all sessions of all projects. Not available in separate chat windows."],
            ],
          },
          "The search finds texts that contain all words, in any order. With **Exact phrase** the text has to appear exactly like that. Text you selected before becomes the search term.",
        ],
      },
    },
    {
      id: "sessions",
      de: {
        title: "Eine alte Session wiederfinden",
        keywords: "session weg verschwunden verlauf finden archiv session-id filter status alte unterhaltung wo ist mein chat",
        body: [
          "Unter **Sessions** in der Navigation stehen die Sessions aller Projekte. Das Suchfeld nimmt Titel, Projekt, Session-ID oder Text aus dem Verlauf.",
          "Mit dem Status-Filter zeigst du zum Beispiel nur laufende, wartende oder beendete Sessions. Archivierte stehen nur unter **Archiv**. Mehr unter [Sessions](sessions).",
        ],
      },
      en: {
        title: "Find an old session again",
        keywords: "session gone disappeared find history archive session id filter status old conversation where is my chat",
        body: [
          "**Sessions** in the navigation lists the sessions of all projects. The search field takes a title, project, session ID or text from the history.",
          "With the status filter you show, for example, only running, waiting or ended sessions. Archived ones are listed only under **Archive**. More under [Sessions](sessions).",
        ],
      },
    },
    {
      id: "files",
      de: {
        title: "Dateien und Text in Dateien",
        keywords: "datei suchen dateiname pfad in datei suchen ersetzen suchen und ersetzen regex regulärer ausdruck node_modules datei nicht gefunden strg+umschalt+f",
        body: [
          {
            head: ["Du suchst", "So geht es"],
            rows: [
              ["eine Datei", "im Reiter **Dateien** in das Feld **Dateiname oder Pfad suchen** tippen, [[Strg+Umschalt+F]] springt hinein"],
              ["Text in der offenen Datei", "[[Strg+F]], mit Schaltern für Groß- und Kleinschreibung, ganze Wörter und reguläre Ausdrücke"],
              ["Text ersetzen", "in Editoren in derselben Leiste mit **Ersetzen** und **Alle ersetzen**"],
            ],
          },
          { note: "Ordner wie `node_modules`, `dist`, `build`, `.git` und die meisten anderen Punkt-Ordner durchsucht die Dateisuche nicht." },
          "Suchst du Text über viele Dateien hinweg, frag die KI im Chat danach.",
        ],
      },
      en: {
        title: "Files and text in files",
        keywords: "find file file name path find in file replace search and replace regex regular expression node_modules file not found ctrl+shift+f",
        body: [
          {
            head: ["You look for", "How"],
            rows: [
              ["a file", "type into **Find by name or path** in the **Files** tab, [[Ctrl+Shift+F]] jumps there"],
              ["text in the open file", "[[Ctrl+F]], with switches for case, whole words and regular expressions"],
              ["replacing text", "in editors in the same bar with **Replace** and **Replace all**"],
            ],
          },
          { note: "The file search leaves out folders like `node_modules`, `dist`, `build`, `.git` and most other dot folders." },
          "If you look for text across many files, ask the AI in the chat.",
        ],
      },
    },
    {
      id: "settings",
      de: {
        title: "Einstellungen suchen",
        keywords: "einstellung finden option wo ist schalter konfiguration suchen",
        body: [
          "Oben in den Einstellungen steht das Feld **Einstellung suchen**. Es findet auch verwandte Wörter, zum Beispiel „Limit“, „Ton“ oder „Update“. Schalter legst du direkt in der Trefferliste um, alles andere öffnet den passenden Bereich.",
          "Von überall geht es mit [[Strg+K]]. Eine Liste aller Bereiche steht unter [Einstellungen](settings).",
        ],
      },
      en: {
        title: "Search the settings",
        keywords: "find setting option where is switch configuration search",
        body: [
          "The settings have a **Search settings** field at the top. It also finds related words, for example \"limit\", \"sound\" or \"update\". You flip switches right in the results, everything else opens the matching section.",
          "[[Ctrl+K]] works from anywhere. A list of all sections is under [Settings](settings).",
        ],
      },
    },
  ],
});
