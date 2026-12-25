import { definePage } from "../types";

export default definePage({
  de: {
    title: "Tastenkürzel",
    lead: "Alle Tasten von FORGE auf einer Seite.",
    keywords: "shortcuts hotkeys tastatur tasten tastenkombination kürzel strg cmd",
  },
  en: {
    title: "Keyboard shortcuts",
    lead: "All keys of FORGE on one page.",
    keywords: "shortcuts hotkeys keyboard keys key combination ctrl cmd",
  },
  sections: [
    {
      id: "app",
      de: {
        title: "Überall in FORGE",
        keywords: "strg+k strg+b strg+j strg+n strg+o strg+tab strg+1 strg+umschalt+n strg+umschalt+e reiter wechseln neue session navigation einklappen session wechseln",
        body: [
          {
            head: ["Taste", "Wirkung"],
            rows: [
              ["[[Strg+K]]", "[Befehlspalette](search) öffnen und schließen"],
              ["[[Strg+N]]", "neue Session im offenen Projekt"],
              ["[[Strg+Umschalt+N]]", "[temporärer Chat](temporary-chat)"],
              ["[[Strg+O]]", "Projekt hinzufügen"],
              ["[[Strg+Tab]]", "nächste offene Session"],
              ["[[Strg+Umschalt+Tab]]", "vorige offene Session"],
              ["[[Strg+1]] bis [[Strg+7]]", "Reiter des Projekts: Chat, Agenten, Git, Dateien, Dev-Tools, Wissen, Einstellungen"],
              ["[[Strg+B]]", "Navigation ein- oder ausklappen"],
              ["[[Strg+J]]", "untere Leiste ein- oder ausblenden"],
              ["[[Strg+Umschalt+E]]", "rechte Seitenleiste ein- oder ausblenden"],
              ["[[Strg+F]]", "[im Chat suchen](search#chat), unter Projekte und Sessions in deren Suchfeld"],
            ],
          },
          "Die Zahlen folgen den sichtbaren Reitern. In einem Projekt ohne Git ist [[Strg+2]] also Dateien. Ist ein Dialog offen, bleiben diese Tasten ohne Wirkung.",
          { note: "Im Terminal gehören [[Strg+K]], [[Strg+B]] und [[Strg+F]] der Shell." },
        ],
      },
      en: {
        title: "Everywhere in FORGE",
        keywords: "ctrl+k ctrl+b ctrl+j ctrl+n ctrl+o ctrl+tab ctrl+1 ctrl+shift+n ctrl+shift+e switch tabs new session collapse sidebar switch session",
        body: [
          {
            head: ["Key", "Effect"],
            rows: [
              ["[[Ctrl+K]]", "open and close the [command palette](search)"],
              ["[[Ctrl+N]]", "new session in the open project"],
              ["[[Ctrl+Shift+N]]", "[temporary chat](temporary-chat)"],
              ["[[Ctrl+O]]", "add project"],
              ["[[Ctrl+Tab]]", "next open session"],
              ["[[Ctrl+Shift+Tab]]", "previous open session"],
              ["[[Ctrl+1]] to [[Ctrl+7]]", "tabs of the project: Chat, Agents, Git, Files, Dev tools, Knowledge, Settings"],
              ["[[Ctrl+B]]", "fold or unfold the navigation"],
              ["[[Ctrl+J]]", "show or hide the bottom panel"],
              ["[[Ctrl+Shift+E]]", "show or hide the right sidebar"],
              ["[[Ctrl+F]]", "[search in chat](search#chat), under Projects and Sessions in their search field"],
            ],
          },
          "The numbers follow the visible tabs. In a project without Git [[Ctrl+2]] is therefore Files. While a dialog is open, these keys do nothing.",
          { note: "In the terminal [[Ctrl+K]], [[Ctrl+B]] and [[Ctrl+F]] belong to the shell." },
        ],
      },
    },
    {
      id: "composer",
      de: {
        title: "Im Eingabefeld",
        keywords: "enter umschalt+enter senden zeilenumbruch neue zeile esc stoppen abbrechen strg+leertaste diktat pfeil hoch frühere nachricht strg+r tab vorschlag slash raute at",
        body: [
          {
            head: ["Taste", "Wirkung"],
            rows: [
              ["[[Enter]]", "senden"],
              ["[[Umschalt+Enter]]", "neue Zeile"],
              ["[[Esc]]", "Vorschläge schließen oder die laufende Arbeit stoppen"],
              ["[[Tab]]", "Vorschlag übernehmen"],
              ["[[Pfeil hoch]] im leeren Feld", "frühere Nachricht zurückholen, mit [[Pfeil runter]] wieder vor"],
              ["[[Strg+R]]", "frühere Nachrichten durchsuchen, noch einmal für die nächste"],
              ["[[Strg+V]]", "Text, Bild oder Datei einfügen"],
              ["`/`", "Befehle"],
              ["`#`", "[Vorlagen](templates)"],
              ["`@`", "andere Projekte und Anbieter"],
            ],
          },
          "Ist **Einstellungen > Allgemein > Enter sendet** aus, sendet [[Strg+Enter]], und [[Enter]] macht eine neue Zeile.",
        ],
      },
      en: {
        title: "In the input field",
        keywords: "enter shift+enter send line break new line esc stop cancel ctrl+space dictation arrow up earlier message ctrl+r tab suggestion slash hash at",
        body: [
          {
            head: ["Key", "Effect"],
            rows: [
              ["[[Enter]]", "send"],
              ["[[Shift+Enter]]", "new line"],
              ["[[Esc]]", "close suggestions or stop the running work"],
              ["[[Tab]]", "take over a suggestion"],
              ["[[Arrow up]] in the empty field", "bring back an earlier message, [[Arrow down]] goes forward again"],
              ["[[Ctrl+R]]", "search earlier messages, press again for the next one"],
              ["[[Ctrl+V]]", "paste text, an image or a file"],
              ["`/`", "commands"],
              ["`#`", "[templates](templates)"],
              ["`@`", "other projects and providers"],
            ],
          },
          "If **Settings > General > Enter sends** is off, [[Ctrl+Enter]] sends and [[Enter]] inserts a new line.",
        ],
      },
    },
    {
      id: "dictation",
      de: {
        title: "Beim Diktieren",
        keywords: "spracheingabe mikrofon leertaste halten sprechen diktat starten beenden verwerfen push to talk",
        body: [
          {
            head: ["Taste", "Wirkung"],
            rows: [
              ["[[Leertaste]] halten", "aufnehmen, solange du hältst. Loslassen fügt den Text ein."],
              ["[[Strg+Leertaste]]", "Diktat starten. Noch einmal beendet es, ohne zu senden."],
              ["[[Enter]]", "beendet ein mit [[Strg+Leertaste]] gestartetes Diktat und sendet"],
              ["[[Esc]]", "Aufnahme verwerfen"],
            ],
          },
          "Mehr zum Diktat steht unter [Eingabefeld](composer).",
        ],
      },
      en: {
        title: "While dictating",
        keywords: "voice input microphone hold space speak start stop discard dictation push to talk",
        body: [
          {
            head: ["Key", "Effect"],
            rows: [
              ["Hold [[Space]]", "records while you hold it. Releasing inserts the text."],
              ["[[Ctrl+Space]]", "start dictation. Pressing it again stops without sending."],
              ["[[Enter]]", "ends a dictation started with [[Ctrl+Space]] and sends"],
              ["[[Esc]]", "discard the recording"],
            ],
          },
          "More about dictation is under [Input field](composer).",
        ],
      },
    },
    {
      id: "find-and-edit",
      de: {
        title: "Suchen, Dateien und Git",
        keywords: "f3 nächster treffer voriger treffer strg+s speichern strg+f datei suchen strg+umschalt+f strg+enter committen editor",
        body: [
          {
            head: ["Wo", "Taste", "Wirkung"],
            rows: [
              ["Suche im Chat", "[[Enter]] oder [[F3]]", "älterer Treffer"],
              ["Suche im Chat", "[[Umschalt+Enter]]", "neuerer Treffer"],
              ["Datei", "[[Strg+F]]", "in der Datei suchen"],
              ["Datei", "[[F3]] und [[Umschalt+F3]]", "nächster und voriger Treffer"],
              ["Editor", "[[Strg+S]]", "speichern"],
              ["Reiter Dateien", "[[Strg+Umschalt+F]]", "Datei nach Name oder Pfad suchen"],
              ["Commit-Nachricht", "[[Strg+Enter]]", "Commit prüfen und erstellen"],
              ["jede Suche", "[[Esc]]", "schließen"],
            ],
          },
        ],
      },
      en: {
        title: "Search, files and Git",
        keywords: "f3 next match previous match ctrl+s save ctrl+f find in file ctrl+shift+f ctrl+enter commit editor",
        body: [
          {
            head: ["Where", "Key", "Effect"],
            rows: [
              ["Search in chat", "[[Enter]] or [[F3]]", "older match"],
              ["Search in chat", "[[Shift+Enter]]", "newer match"],
              ["File", "[[Ctrl+F]]", "find in the file"],
              ["File", "[[F3]] and [[Shift+F3]]", "next and previous match"],
              ["Editor", "[[Ctrl+S]]", "save"],
              ["Files tab", "[[Ctrl+Shift+F]]", "find a file by name or path"],
              ["Commit message", "[[Ctrl+Enter]]", "review and create the commit"],
              ["any search", "[[Esc]]", "close"],
            ],
          },
        ],
      },
    },
    {
      id: "mouse",
      de: {
        title: "Mit der Maus",
        keywords: "umschalt klick ziehen herausziehen drag rechtsklick maus daneben öffnen",
        body: [
          {
            head: ["Aktion", "Wirkung"],
            rows: [
              ["[[Umschalt]] und Klick auf Session oder Projekt links", "öffnet sie in der [geteilten Ansicht](interface#split-view)"],
              ["Session aus der Navigation ziehen", "öffnet ein [eigenes Fenster](interface#chat-windows)"],
              ["Dateien ins Eingabefeld ziehen", "hängt sie an"],
              ["Rechtsklick", "zeigt die passenden Aktionen"],
            ],
          },
        ],
      },
      en: {
        title: "With the mouse",
        keywords: "shift click drag out right-click mouse open beside",
        body: [
          {
            head: ["Action", "Effect"],
            rows: [
              ["[[Shift]] and click on a session or project on the left", "opens it in the [split view](interface#split-view)"],
              ["Drag a session out of the navigation", "opens a [window of its own](interface#chat-windows)"],
              ["Drag files into the input field", "attaches them"],
              ["Right-click", "shows the matching actions"],
            ],
          },
        ],
      },
    },
    {
      id: "macos",
      de: {
        title: "Unter macOS",
        keywords: "mac command cmd befehlstaste control option apple tastatur menüleiste einstellungen komma",
        body: [
          "Nimm [[Cmd]] statt [[Strg]]. FORGE zeigt die Tasten in der App schon so an. Drei Ausnahmen bleiben bei [[Ctrl]]:",
          {
            list: [
              "[[Ctrl+Tab]] und [[Ctrl+Umschalt+Tab]] wechseln die Session, weil [[Cmd+Tab]] die App wechselt.",
              "[[Ctrl+R]] durchsucht frühere Nachrichten.",
              "[[Ctrl+Leertaste]] startet das Diktat.",
            ],
          },
          "[[Cmd+,]] öffnet die Einstellungen. Fast alle Aktionen stehen außerdem in der Menüleiste.",
        ],
      },
      en: {
        title: "On macOS",
        keywords: "mac command cmd key control option apple keyboard menu bar settings comma",
        body: [
          "Use [[Cmd]] instead of [[Ctrl]]. The app already shows the keys that way. Three exceptions stay with [[Ctrl]]:",
          {
            list: [
              "[[Ctrl+Tab]] and [[Ctrl+Shift+Tab]] switch the session, because [[Cmd+Tab]] switches apps.",
              "[[Ctrl+R]] searches earlier messages.",
              "[[Ctrl+Space]] starts dictation.",
            ],
          },
          "[[Cmd+,]] opens the settings. Almost all actions are also in the menu bar.",
        ],
      },
    },
  ],
});
