import { definePage } from "../types";

export default definePage({
  de: {
    title: "Sessions",
    lead: "Eine Session ist eine Unterhaltung mit der KI in einem Projekt. Du kannst sie unterbrechen, fortsetzen, verzweigen und zurückspulen.",
    keywords: "chat unterhaltung gespräch konversation thread verlauf session sitzung",
  },
  en: {
    title: "Sessions",
    lead: "A session is a conversation with the AI in a project. You can interrupt it, continue it, branch it and rewind it.",
    keywords: "chat conversation thread history session",
  },
  sections: [
    {
      id: "start",
      de: {
        title: "Session starten",
        keywords: "neue session neuer chat anfangen beginnen erstellen neues gespräch /clear /new chat leeren start new session",
        body: [
          {
            steps: [
              "Öffne ein Projekt und klick oben rechts auf **Neu**, oder drück [[Strg+N]].",
              "Wähle bei Bedarf Anbieter, Modell und Effort im Menü unten rechts im Eingabefeld. Siehe [Modell und Effort](models).",
              "Schreib deinen Auftrag und sende ihn. Erst damit beginnt die Session.",
            ],
          },
          "Die KI arbeitet im Ordner des Projekts, mit dem [Rechteprofil](permissions) des Projekts. In einem laufenden Chat startet auch `/clear` ein neues Gespräch. Das bisherige bleibt in der Liste.",
          "Den Titel vergibt FORGE selbst und passt ihn an deine letzten Nachrichten an. Von Hand umbenennen lässt sich eine Session nicht.",
        ],
      },
      en: {
        title: "Start a session",
        keywords: "new session new chat begin create new conversation /clear /new clear chat neue session starten",
        body: [
          {
            steps: [
              "Open a project and click **New** at the top right, or press [[Ctrl+N]].",
              "If needed, choose provider, model and effort in the menu at the bottom right of the input. See [Model and effort](models).",
              "Write your task and send it. Only then does the session begin.",
            ],
          },
          "The AI works in the folder of the project, with the [permission profile](permissions) of the project. In a running chat, `/clear` also starts a new conversation. The previous one stays in the list.",
          "FORGE sets the title itself and adapts it to your latest messages. You cannot rename a session by hand.",
        ],
      },
    },
    {
      id: "continue",
      de: {
        title: "Session finden und fortsetzen",
        keywords: "weitermachen wiederaufnehmen alte session öffnen resume verlauf wiederfinden liste aller sessions nach neustart weiterarbeiten suchen",
        body: [
          "Eine Session bleibt mit ihrem Verlauf gespeichert, auch wenn ihr Prozess beendet ist oder FORGE neu startet. Öffne sie und schreib eine Nachricht, dann geht sie weiter.",
          {
            head: ["Wo", "Was du dort findest"],
            rows: [
              ["Sessionname oben neben dem Projekt", "Die Sessions dieses Projekts, auch solche aus dem Terminal"],
              ["Navigation links unter **Geöffnet**", "Geöffnete Projekte mit ihren laufenden Sessions"],
              ["**Sessions** in der Navigation", "Alle Sessions aller Projekte, mit Filter nach Status und Suche in Titeln und Verläufen"],
              ["[[Strg+K]]", "Sessions nach Titel und Text aus den Unterhaltungen. Siehe [Suche](search)"],
              ["[[Strg+Tab]]", "Die nächste offene Session, mit [[Strg+Umschalt+Tab]] die vorherige"],
            ],
          },
          "Weißt du nicht mehr, worum es ging, wähle im Menü **Weitere Aktionen** den Punkt **Session zusammenfassen**. Die KI fasst dann den gespeicherten Verlauf zusammen.",
        ],
      },
      en: {
        title: "Find and continue a session",
        keywords: "resume reopen old session continue after restart history list of all sessions search pick up again",
        body: [
          "A session stays saved with its history, even when its process has ended or FORGE restarts. Open it and write a message, and it goes on.",
          {
            head: ["Where", "What you find there"],
            rows: [
              ["Session name at the top, next to the project", "The sessions of this project, including those from the terminal"],
              ["Navigation on the left under **Open**", "Open projects with their running sessions"],
              ["**Sessions** in the navigation", "All sessions of all projects, with a status filter and a search in titles and transcripts"],
              ["[[Ctrl+K]]", "Sessions by title and text from the conversations. See [Search](search)"],
              ["[[Ctrl+Tab]]", "The next open session, with [[Ctrl+Shift+Tab]] the previous one"],
            ],
          },
          "If you no longer know what it was about, choose **Summarize session** in the menu **More actions**. The AI then summarizes the saved history.",
        ],
      },
    },
    {
      id: "terminal",
      de: {
        title: "Sessions aus dem Terminal übernehmen",
        keywords: "claude --resume terminal cli konsole importieren bestehende unterhaltung übernehmen claude code session in forge öffnen",
        body: [
          "Hast du Claude Code, Codex oder Antigravity im Terminal im selben Ordner benutzt, stehen diese Gespräche in der Session-Auswahl des Projekts mit dem Hinweis **Terminal**.",
          {
            steps: [
              "Klick oben auf den Sessionnamen.",
              "Wähle das Gespräch mit dem Hinweis **Terminal**.",
              "Schreib eine Nachricht. FORGE übernimmt den bisherigen Verlauf und führt das Gespräch als Session weiter.",
            ],
          },
          "Der Anbieter steht dabei fest, denn das Gespräch gehört zu seinem Programm.",
        ],
      },
      en: {
        title: "Take over sessions from the terminal",
        keywords: "claude --resume terminal cli console import existing conversation open claude code session in forge",
        body: [
          "If you used Claude Code, Codex or Antigravity in the terminal in the same folder, those conversations are in the session picker of the project, marked **Terminal**.",
          {
            steps: [
              "Click the session name at the top.",
              "Choose the conversation marked **Terminal**.",
              "Write a message. FORGE takes over the previous history and continues the conversation as a session.",
            ],
          },
          "The provider is fixed in that case, because the conversation belongs to its program.",
        ],
      },
    },
    {
      id: "edit",
      de: {
        title: "Gesendete Nachricht bearbeiten",
        keywords: "nachricht ändern korrigieren tippfehler prompt editieren rückgängig nochmal senden stift edit message",
        body: [
          {
            steps: [
              "Fahr mit der Maus über deine Nachricht und klick auf den Stift, oder wähle **Bearbeiten** per Rechtsklick.",
              "Ändere den Text und sende ihn.",
            ],
          },
          "Ein laufender Durchlauf bricht ab. Die KI macht mit dem neuen Text weiter, alles danach fällt weg. Dateien bleiben, wie sie sind, und Anhänge werden nicht erneut gesendet.",
          "Nachrichten, die FORGE selbst geschickt hat, lassen sich nicht bearbeiten. Hat Claude Code den Verlauf inzwischen komprimiert, geht es bei älteren Nachrichten nicht mehr.",
        ],
      },
      en: {
        title: "Edit a sent message",
        keywords: "change message correct typo edit prompt undo resend pencil nachricht bearbeiten",
        body: [
          {
            steps: [
              "Move the mouse over your message and click the pencil, or choose **Edit** with a right click.",
              "Change the text and send it.",
            ],
          },
          "A running turn stops. The AI continues with the new text, everything after it is dropped. Files stay as they are, and attachments are not sent again.",
          "Messages FORGE sent itself cannot be edited. If Claude Code has compacted the history since, older messages can no longer be edited.",
        ],
      },
    },
    {
      id: "rewind",
      de: {
        title: "Dateien zurücksetzen",
        keywords: "zurückspulen rückgängig undo rewind checkpoint änderungen der ki verwerfen alten stand wiederherstellen kaputt gemacht nichts zurückzusetzen",
        body: [
          "Du kannst alle Dateiänderungen zurücknehmen, die die KI seit einer Nachricht gemacht hat. Der Chatverlauf bleibt.",
          {
            steps: [
              "Fahr mit der Maus über die Nachricht, vor der alles noch stimmte, und klick auf den Pfeil **Dateien auf diesen Stand zurücksetzen**.",
              "FORGE zeigt die betroffenen Dateien und Zeilen.",
              "Bestätige mit **Zurücksetzen**.",
            ],
          },
          {
            list: [
              "Claude Code legt dafür eigene Sicherungspunkte an. Sie kennen nur seine eigenen Änderungen, nicht die aus [weitergegebener Arbeit](delegation).",
              "Bei Codex und Antigravity hält FORGE vor jedem Durchlauf den Git-Stand fest. Das geht nur in Projekten mit Git.",
              "Hat seit der Nachricht der Anbieter gewechselt, geht es nur bis zum letzten Wechsel zurück.",
              "Solange die KI arbeitet, musst du sie erst stoppen.",
            ],
          },
          "Einen früheren Commit holst du im Bereich [Git](git) zurück.",
        ],
      },
      en: {
        title: "Reset files",
        keywords: "rewind undo checkpoint revert the ai's changes restore earlier state broke my code nothing to reset zurücksetzen",
        body: [
          "You can take back all file changes the AI made since a message. The chat history stays.",
          {
            steps: [
              "Move the mouse over the message before which everything was still right, and click the arrow **Reset files to this point**.",
              "FORGE shows the affected files and lines.",
              "Confirm with **Reset**.",
            ],
          },
          {
            list: [
              "Claude Code creates its own checkpoints for this. They only know its own changes, not those from [work it handed on](delegation).",
              "With Codex and Antigravity, FORGE records the Git state before every run. This only works in projects with Git.",
              "If the provider changed since the message, you can only go back to the last change.",
              "While the AI is working, you have to stop it first.",
            ],
          },
          "To go back to an earlier commit, use the [Git](git) area.",
        ],
      },
    },
    {
      id: "branch",
      de: {
        title: "Session verzweigen",
        keywords: "fork kopie duplizieren zweiter versuch andere lösung ausprobieren abzweigen branch from here",
        body: [
          "Eine Verzweigung ist eine neue Session mit dem bisherigen Verlauf. Das Original bleibt unverändert.",
          {
            list: [
              "**Ab einer Nachricht:** Fahr mit der Maus über sie und klick auf **Ab hier verzweigen**. Die Nachricht steht danach im Eingabefeld der neuen Session, und du kannst sie ändern.",
              "**Der ganze Verlauf:** [[Strg+K]], dann **Session verzweigen**.",
            ],
          },
          "Mit **Dateien auch zurücksetzen** machst du zugleich die Dateiänderungen seit dieser Nachricht rückgängig. Beide Sessions arbeiten im selben Ordner, das gilt also auch für die bisherige. Willst du zwei Lösungen getrennt ausprobieren, nimm [parallele Agenten](agents).",
          "Antigravity kann nicht selbst bei einer Nachricht verzweigen. FORGE beginnt dann ein neues Gespräch und gibt den Verlauf als Text mit.",
        ],
      },
      en: {
        title: "Branch a session",
        keywords: "fork copy duplicate second attempt try another solution verzweigen",
        body: [
          "A branch is a new session with the history so far. The original stays unchanged.",
          {
            list: [
              "**From a message:** Move the mouse over it and click **Branch from here**. The message then stands in the input of the new session, and you can change it.",
              "**The whole history:** [[Ctrl+K]], then **Fork session**.",
            ],
          },
          "With **Also reset files** you also undo the file changes since that message. Both sessions work in the same folder, so this applies to the previous one too. To try two solutions separately, use [parallel agents](agents).",
          "Antigravity cannot branch at a message by itself. FORGE then starts a new conversation and hands over the history as text.",
        ],
      },
    },
    {
      id: "long-sessions",
      de: {
        title: "Lange Sessions: komprimieren oder neu beginnen",
        keywords: "kontext voll komprimieren compact /compact prompt is too long zusammenfassen limit schnell voll übergabe handoff token verbrauch senken kontextfenster",
        body: [
          "Jede Nachricht schickt den ganzen Verlauf mit. Lange Sessions verbrauchen deshalb mehr vom Limit. Ab 50 % zeigt das Eingabefeld, wie voll der Kontext ist.",
          {
            head: ["Weg", "Was passiert"],
            rows: [
              ["**Kontext komprimieren** oder `/compact`", "Die KI fasst den Verlauf in dieser Session zusammen und arbeitet damit weiter. Im Chat siehst du weiter alles."],
              ["**In neuer Session weitermachen**", "Eine neue Session übernimmt das Wissen als Zusammenfassung. Die alte bleibt, wie sie ist. Text im Eingabefeld zieht mit um."],
            ],
          },
          "Ab 600.000 Tokens Kontext schlägt FORGE beides über dem Eingabefeld vor. Die Schwelle änderst du unter **Einstellungen > Sessions > Lange Sessions melden**, von 100.000 bis 800.000 Tokens oder **Aus**.",
          "Meldet Claude Code, dass die Unterhaltung zu lang ist, komprimiert FORGE einmal von selbst und schickt deine Nachricht noch einmal. Weitere Einstellungen zum Kontext stehen unter [Modell und Effort](models).",
        ],
      },
      en: {
        title: "Long sessions: compact or start fresh",
        keywords: "context full compact /compact prompt is too long summarize limit fills up fast handoff reduce token usage context window",
        body: [
          "Every message sends the whole history again. Long sessions therefore use more of the limit. From 50% on, the input shows how full the context is.",
          {
            head: ["Way", "What happens"],
            rows: [
              ["**Compact context** or `/compact`", "The AI summarizes the history in this session and goes on with the summary. You still see everything in the chat."],
              ["**Continue in a new session**", "A new session takes over the knowledge as a summary. The old one stays as it is. Text in the input moves along."],
            ],
          },
          "From 600,000 tokens of context, FORGE suggests both above the input. You change the threshold under **Settings > Sessions > Report long sessions**, from 100,000 to 800,000 tokens or **Off**.",
          "If Claude Code reports that the conversation is too long, FORGE compacts once by itself and sends your message again. More context settings are described under [Model and effort](models).",
        ],
      },
    },
    {
      id: "background",
      de: {
        title: "Aufgaben im Hintergrund",
        keywords: "hintergrundaufgabe subagent befehl läuft noch ausgabe ansehen stoppen lange befehle build dev-server zeitlimit in den hintergrund verschieben",
        body: [
          "Befehle und Subagenten können im Hintergrund weiterlaufen, während du weiterschreibst. Die KI meldet sich in der Session, sobald eine Aufgabe fertig ist.",
          {
            list: [
              "Laufende Aufgaben stehen im Chat. Dort öffnest du ihre Ausgabe, stoppst eine einzelne Aufgabe oder schreibst ihr eine Nachricht.",
              "Einen laufenden Subagenten schickst du mit **In den Hintergrund** nach hinten.",
              "Die Ausgabe eines Befehls gibt es nur, solange die Session läuft.",
            ],
          },
          {
            head: ["Einstellung unter **Einstellungen > Sessions**", "Standard", "Wirkung"],
            rows: [
              ["**Lange Aufgaben in den Hintergrund**", "Aus", "Subagenten und MCP-Aufrufe gehen nach etwa zwei Minuten von selbst in den Hintergrund."],
              ["**Zeitlimit für Hintergrund-Befehle**", "30 Minuten", "So lange darf ein Befehl laufen, höchstens 2 Stunden. Danach stoppt Claude Code ihn."],
            ],
          },
          "Beides wirkt ab dem nächsten Start einer Session. Antigravity meldet FORGE keine Hintergrundbefehle.",
        ],
      },
      en: {
        title: "Background tasks",
        keywords: "background task subagent command still running view output stop long commands build dev server time limit move to background",
        body: [
          "Commands and subagents can keep running in the background while you go on writing. The AI reports back in the session once a task is done.",
          {
            list: [
              "Running tasks are shown in the chat. There you open their output, stop a single task or write it a message.",
              "You send a running subagent to the background with **Move to background**.",
              "The output of a command is only available while the session runs.",
            ],
          },
          {
            head: ["Setting under **Settings > Sessions**", "Default", "Effect"],
            rows: [
              ["**Move long tasks to the background**", "Off", "Subagents and MCP calls move to the background by themselves after about two minutes."],
              ["**Time limit for background commands**", "30 minutes", "How long a command may run, 2 hours at most. After that Claude Code stops it."],
            ],
          },
          "Both take effect the next time a session starts. Antigravity does not report background commands to FORGE.",
        ],
      },
    },
    {
      id: "idle",
      de: {
        title: "Untätige Sessions und Prozesse beenden",
        keywords: "arbeitsspeicher ram verbrauch prozess beenden session schließen idle leerlauf automatisch geschlossen timeout claude prozess",
        body: [
          "Jede laufende Session hat einen eigenen Prozess. Nach 1 Stunde ohne Aktivität beendet FORGE ihn. Die Session bleibt erhalten und läuft mit der nächsten Nachricht weiter.",
          "Die Zeit stellst du unter **Einstellungen > Sessions > Untätige Sessions schließen nach** ein: 15 oder 30 Minuten, 1, 2 oder 4 Stunden oder **Aus**. Ist der Arbeitsspeicher knapp, schließt FORGE unter Windows und Linux schon nach 10 Minuten. Arbeitet die Session noch, etwa im Hintergrund, bleibt ihr Prozess.",
          "Von Hand geht es im Menü **Weitere Aktionen** mit **Prozess beenden**. Das bricht auch Aufgaben im Hintergrund ab.",
        ],
      },
      en: {
        title: "Idle sessions and ending processes",
        keywords: "memory ram usage end process close session idle automatically closed timeout claude process",
        body: [
          "Every running session has a process of its own. After 1 hour without activity, FORGE ends it. The session is kept and continues with the next message.",
          "You set the time under **Settings > Sessions > Close idle sessions after**: 15 or 30 minutes, 1, 2 or 4 hours, or **Off**. When memory runs low, FORGE closes them after 10 minutes already on Windows and Linux. If the session is still working, for example in the background, its process stays.",
          "By hand, choose **End process** in the menu **More actions**. This also cancels background tasks.",
        ],
      },
    },
    {
      id: "view",
      de: {
        title: "Im Chat zurechtfinden",
        keywords: "ansicht filtern nur meine prompts nur antworten datei suchen im chat strg+f fragenleiste springen vorherige frage nachricht kopieren zusammenfassung",
        body: [
          {
            head: ["Ansicht", "Zeigt"],
            rows: [
              ["**Alles**", "Den ganzen Verlauf"],
              ["**Prompts**", "Nur deine Nachrichten"],
              ["**Antworten**", "Nur die Antworten der KI, ohne Werkzeuge"],
              ["**Datei**", "Nur die zuletzt von der KI bearbeitete Datei"],
            ],
          },
          "Du wechselst die Ansicht in der Leiste oben. Ist sie zu schmal, stehen die Ansichten im Menü **Weitere Aktionen**.",
          {
            list: [
              "**Fragen:** Die Leiste am Rand des Chats hat einen Strich je Frage von dir. Ein Klick springt dorthin. In der Suche mit [[Strg+K]] geht das auch: **Chat: Zur vorherigen Frage**.",
              "**Suchen:** [[Strg+F]] durchsucht den ganzen Verlauf, auf Wunsch auch alle Sessions des Projekts oder aller Projekte.",
              "**Kopieren:** Jede Nachricht und jede Antwort lässt sich einzeln kopieren.",
            ],
          },
        ],
      },
      en: {
        title: "Find your way in the chat",
        keywords: "view filter only my prompts only answers file search in chat ctrl+f question rail jump previous question copy message",
        body: [
          {
            head: ["View", "Shows"],
            rows: [
              ["**All**", "The whole history"],
              ["**Prompts**", "Only your messages"],
              ["**Answers**", "Only the AI's answers, without tools"],
              ["**File**", "Only the file the AI edited last"],
            ],
          },
          "You switch the view in the bar at the top. If it is too narrow, the views are in the menu **More actions**.",
          {
            list: [
              "**Questions:** The rail at the edge of the chat has one mark for each of your questions. A click jumps there. The search with [[Ctrl+K]] can do it too: **Chat: Go to the previous question**.",
              "**Search:** [[Ctrl+F]] searches the whole history, and if you like all sessions of the project or of all projects.",
              "**Copy:** Every message and every answer can be copied on its own.",
            ],
          },
        ],
      },
    },
    {
      id: "archive",
      de: {
        title: "Archivieren und löschen",
        keywords: "ausblenden aufräumen entfernen session löschen alle sessions löschen archiv wiederherstellen aus dem archiv holen verlauf löschen",
        body: [
          "**Archivieren** blendet eine Session aus, ihr Verlauf bleibt. Du findest den Punkt per Rechtsklick auf die Session und im Menü **Weitere Aktionen**. Solange die KI arbeitet, geht es nicht.",
          "Das Archiv öffnest du in der Session-Auswahl des Projekts über **Archiv** oder unter **Sessions** mit dem Filter **Archiv**. Eine archivierte Session kannst du lesen. Zum Weiterschreiben holst du sie mit **Aus dem Archiv holen** zurück.",
          "**Session löschen** entfernt sie mit dem ganzen Verlauf aus FORGE. Dateien im Projekt bleiben unverändert. Mit **Auch beim Anbieter löschen** verschwindet auch das Transkript des Programms. Ohne diesen Haken taucht das Gespräch wieder als Terminal-Session auf.",
          { warn: "**Alle löschen** unter **Sessions** entfernt die Sessions aller Projekte. Nur das Archiv bleibt stehen." },
        ],
      },
      en: {
        title: "Archive and delete",
        keywords: "hide clean up remove delete session delete all sessions archive restore bring back from archive delete history",
        body: [
          "**Archive** hides a session, its history stays. You find it with a right click on the session and in the menu **More actions**. It does not work while the AI is working.",
          "You open the archive in the session picker of the project with **Archive**, or under **Sessions** with the filter **Archive**. You can read an archived session. To write again, use **Bring back from the archive**.",
          "**Delete session** removes it from FORGE along with its entire history. Files in the project stay unchanged. With **Also delete at the provider**, the transcript of the program goes too. Without that check mark, the conversation reappears as a terminal session.",
          { warn: "**Delete all** under **Sessions** removes the sessions of all projects. Only the archive stays." },
        ],
      },
    },
  ],
});
