import { definePage } from "../types";

export default definePage({
  de: {
    title: "Temporärer Chat und Chat-Fenster",
    lead: "Ein Chat ohne Projekt für schnelle Fragen, und jede Session auf Wunsch in einem eigenen Fenster.",
    keywords: "schneller chat ohne projekt ghost chat eigenes fenster auskoppeln",
  },
  en: {
    title: "Temporary chat and chat windows",
    lead: "A chat without a project for quick questions, and any session in a window of its own if you like.",
    keywords: "quick chat without project ghost chat own window detach pop out",
  },
  sections: [
    {
      id: "start",
      de: {
        title: "Temporären Chat starten",
        keywords: "schnelle frage ohne projekt fragen chat ohne ordner strg+umschalt+n inkognito neuer temporärer chat",
        body: [
          "Klick in der Navigation neben **Geöffnet** auf das Symbol **Temporärer Chat**, oder drück [[Strg+Umschalt+N]]. In der [Suche](search) heißt er **Temporärer Chat ohne Projekt**.",
          {
            list: [
              "Er kennt keine früheren Chats, auch keine anderen temporären.",
              "Er hat kein Git, keine Agenten, kein Projektwissen und keine Dev-Tools.",
              "Eingabefeld, Modellwahl, Anhänge und Diktat funktionieren wie in jeder [Session](sessions).",
              "Deine [globalen Regeln](rules) gelten auch hier.",
            ],
          },
        ],
      },
      en: {
        title: "Start a temporary chat",
        keywords: "quick question ask without a project chat without folder ctrl+shift+n incognito new temporary chat",
        body: [
          "In the navigation, click the **Temporary chat** icon next to **Open**, or press [[Ctrl+Shift+N]]. In the [search](search) it is called **Temporary chat without a project**.",
          {
            list: [
              "It knows nothing of earlier chats, other temporary ones included.",
              "It has no Git, no agents, no project knowledge and no dev tools.",
              "Input, model choice, attachments and dictation work as in any [session](sessions).",
              "Your [global rules](rules) apply here too.",
            ],
          },
        ],
      },
    },
    {
      id: "deletion",
      de: {
        title: "Löschen nach 30 Tagen",
        keywords: "automatisch gelöscht aufbewahrung wie lange speicherort tmp ordner dateien weg behalten temporären chat dauerhaft speichern",
        body: [
          "FORGE löscht einen temporären Chat 30 Tage nach der letzten Änderung, zusammen mit den Dateien, die dabei entstanden sind. Schreibst du weiter, beginnt die Frist neu. Archivieren schützt nicht davor.",
          "Jeder Chat arbeitet in einem eigenen Ordner unter `tmp` in deinem **Ordner für neue Projekte**. Hast du keinen festgelegt, liegt `tmp` im Datenordner von FORGE.",
          "Ein temporärer Chat lässt sich nicht in ein Projekt umwandeln. Willst du die Dateien behalten, kopiere sie in einen anderen Ordner und füge ihn als [Projekt](projects) hinzu. Fügst du einen Unterordner von `tmp` selbst als Projekt hinzu, lässt das Aufräumen ihn stehen.",
        ],
      },
      en: {
        title: "Deleted after 30 days",
        keywords: "deleted automatically retention how long where stored tmp folder files gone keep temporary chat save permanently",
        body: [
          "FORGE deletes a temporary chat 30 days after the last change, along with the files it created. If you go on writing, the period starts again. Archiving does not protect it.",
          "Each chat works in a folder of its own under `tmp` in your **Folder for new projects**. If you have not set one, `tmp` is in the data folder of FORGE.",
          "A temporary chat cannot be turned into a project. To keep the files, copy them to another folder and add it as a [project](projects). If you add a subfolder of `tmp` itself as a project, the cleanup leaves it alone.",
        ],
      },
    },
    {
      id: "chat-windows",
      de: {
        title: "Session in eigenem Fenster öffnen",
        keywords: "auskoppeln fenster lösen zweiter monitor chat fenster immer im vordergrund anheften nadel pin zurückholen chat verschwunden",
        body: [
          "Jede Session lässt sich in ein eigenes Fenster lösen, zum Beispiel für einen zweiten Monitor.",
          {
            steps: [
              "Klick die Session in der Navigation mit rechts an und wähle **In eigenem Fenster öffnen**. Oder zieh sie aus der Navigation heraus.",
              "Soll das Fenster über anderen Programmen bleiben, klick in seiner Kopfzeile auf die Nadel.",
              "**Zurückholen** schließt das Fenster und zeigt den Chat wieder im Hauptfenster.",
            ],
          },
          "Solange der Chat ein eigenes Fenster hat, zeigt das Hauptfenster an seiner Stelle einen Hinweis. Freigaben und Antworten laufen dann im Chat-Fenster. Mehrere Sessions nebeneinander zeigt auch die [geteilte Ansicht](interface).",
        ],
      },
      en: {
        title: "Open a session in its own window",
        keywords: "detach pop out window second monitor chat window always on top pin bring back chat disappeared",
        body: [
          "Any session can be moved to a window of its own, for example for a second monitor.",
          {
            steps: [
              "Right-click the session in the navigation and choose **Open in own window**. Or drag it out of the navigation.",
              "If the window should stay above other programs, click the pin in its header.",
              "**Bring back** closes the window and shows the chat in the main window again.",
            ],
          },
          "While the chat has its own window, the main window shows a note in its place. Approvals and answers then happen in the chat window. The [split view](interface) also shows several sessions side by side.",
        ],
      },
    },
  ],
});
