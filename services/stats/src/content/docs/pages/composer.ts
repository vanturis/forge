import { definePage } from "../types";

export default definePage({
  de: {
    title: "Eingabefeld",
    lead: "Schreiben, diktieren, Dateien anhängen, Befehle und Vorlagen aufrufen, und der KI während der Arbeit weitere Anweisungen geben.",
    keywords: "composer nachricht schreiben prompt eingabe textfeld",
  },
  en: {
    title: "The input",
    lead: "Write, dictate, attach files, call commands and templates, and give the AI further instructions while it works.",
    keywords: "composer write message prompt input text field",
  },
  sections: [
    {
      id: "send",
      de: {
        title: "Senden und neue Zeile",
        keywords: "enter sendet zeilenumbruch absatz umschalt+enter strg+enter absenden nachricht wird nicht gesendet tastatur",
        body: [
          "[[Enter]] sendet, [[Umschalt+Enter]] macht eine neue Zeile. Schaltest du **Einstellungen > Allgemein > Enter sendet** aus, sendet [[Strg+Enter]] und [[Enter]] macht die neue Zeile.",
          "Wartet oben eine Freigabe oder eine Rückfrage, beantworte sie zuerst. Vorher geht keine neue Nachricht raus.",
        ],
      },
      en: {
        title: "Send and new line",
        keywords: "enter sends line break paragraph shift+enter ctrl+enter submit message is not sent keyboard",
        body: [
          "[[Enter]] sends, [[Shift+Enter]] makes a new line. If you switch off **Settings > General > Enter sends**, [[Ctrl+Enter]] sends and [[Enter]] makes the new line.",
          "If an approval or a question is waiting above, answer it first. No new message goes out before that.",
        ],
      },
    },
    {
      id: "while-working",
      de: {
        title: "Während die KI arbeitet: dazwischen schreiben und stoppen",
        keywords: "unterbrechen abbrechen stop esc warteschlange queue dazwischen senden nachricht nachreichen korrigieren ki anhalten nebenfrage btw",
        body: [
          {
            list: [
              "**Weitere Anweisung:** Schreib einfach und sende. Die KI übernimmt die Nachricht beim nächsten Schritt. Das geht mit Claude Code, Codex und Antigravity.",
              "**Stoppen:** [[Esc]] im Eingabefeld oder der Knopf **Stoppen** bricht den Durchlauf ab. Danach kannst du weiterschreiben.",
              "**Nebenfrage:** `/btw` und eine Frage. Die KI antwortet aus dem bisherigen Gespräch, ohne Werkzeuge und ohne den Durchlauf zu unterbrechen. Die Antwort steht über dem Eingabefeld und kommt nicht in den Verlauf.",
            ],
          },
          { note: "Eine Nebenfrage geht erst, wenn die Session läuft, also nach der ersten Nachricht." },
        ],
      },
      en: {
        title: "While the AI works: write in between and stop",
        keywords: "interrupt cancel stop esc queue send now add message correct halt ai side question btw",
        body: [
          {
            list: [
              "**Another instruction:** Just write and send. The AI picks up the message at the next step. This works with Claude Code, Codex and Antigravity.",
              "**Stop:** [[Esc]] in the input or the button **Stop** ends the run. After that you can go on writing.",
              "**Side question:** `/btw` and a question. The AI answers from the conversation so far, without tools and without interrupting the run. The answer appears above the input and stays out of the history.",
            ],
          },
          { note: "Side questions only work once the session runs, so after the first message." },
        ],
      },
    },
    {
      id: "attachments",
      de: {
        title: "Bilder und Dateien anhängen",
        keywords: "screenshot einfügen strg+v bild hochladen pdf anhang drag and drop hineinziehen büroklammer datei zu groß maximal grenze",
        body: [
          {
            list: [
              "**Einfügen:** Kopiere ein Bild oder eine Datei und drück [[Strg+V]] im Eingabefeld.",
              "**Hineinziehen:** Zieh Dateien aus dem Dateimanager auf den Chat.",
              "**Auswählen:** Klick auf die Büroklammer (**Dateien anhängen**).",
            ],
          },
          "Wo du ein Bild anhängst, steht im Text **[Bild #1]**. So weiß die KI, welches Bild du an welcher Stelle meinst. Zeigst du oben auf ein Bild, leuchtet seine Stelle im Text auf. Ein Klick auf das Bild setzt die Marke noch einmal an den Cursor.",
          "Es gehen Bilder, PDFs und Textdateien, höchstens 10 je Nachricht. Eine eingefügte Datei darf 100 MB groß sein. Große eingefügte Bilder verkleinert FORGE auf 2000 Pixel an der langen Seite.",
          "Codex und Antigravity bekommen Bilder direkt, PDFs und Textdateien als Pfad, den sie dann lesen. Auch sehr lange Texte sind kein Problem: FORGE legt sie als Datei ab, die die KI liest.",
        ],
      },
      en: {
        title: "Attach images and files",
        keywords: "paste screenshot ctrl+v upload image pdf attachment drag and drop paperclip file too large maximum limit",
        body: [
          {
            list: [
              "**Paste:** Copy an image or a file and press [[Ctrl+V]] in the input.",
              "**Drag in:** Drag files from the file manager onto the chat.",
              "**Choose:** Click the paperclip (**Attach files**).",
            ],
          },
          "Where you attach an image, the text says **[Image #1]**. That tells the AI which image you mean at which point. Point at an image above and its place in the text lights up. A click on the image puts the mark at the cursor once more.",
          "Images, PDFs and text files work, 10 per message at most. A pasted file may be up to 100 MB. FORGE scales large pasted images down to 2000 pixels on the long side.",
          "Codex and Antigravity get images directly, PDFs and text files as a path they then read. Very long texts are no problem either: FORGE stores them as a file the AI reads.",
        ],
      },
    },
    {
      id: "dictation",
      de: {
        title: "Diktieren",
        keywords: "sprechen spracheingabe mikrofon voice speech leertaste halten diktat geht nicht zugriff verweigert mikrofon nicht verfügbar nichts erkannt",
        body: [
          "Das Diktat nutzt die Spracheingabe von Claude, du musst dafür in Claude Code angemeldet sein. Der Text erscheint beim Sprechen im Eingabefeld.",
          {
            head: ["So startest du", "So endet es"],
            rows: [
              ["Leertaste im Eingabefeld gedrückt halten", "Loslassen fügt den Text ein, [[Esc]] verwirft ihn"],
              ["[[Strg+Leertaste]] oder Klick auf das Mikrofon", "[[Enter]] sendet, [[Strg+Leertaste]] beendet ohne zu senden, [[Esc]] verwirft"],
            ],
          },
          "Meldet FORGE **Mikrofon nicht verfügbar**, erlaube den Zugriff:",
          {
            list: [
              "**Windows:** Einstellungen, Datenschutz und Sicherheit, Mikrofon, Zugriff für Desktop-Apps.",
              "**macOS:** Klick in der Meldung auf **Zugriff anfragen**, oder erlaube FORGE in den Systemeinstellungen unter Datenschutz & Sicherheit, Mikrofon.",
              "**Linux:** Erlaube FORGE den Zugriff in den Einstellungen deines Systems.",
            ],
          },
        ],
      },
      en: {
        title: "Dictate",
        keywords: "speak voice input microphone speech hold space dictation not working access denied microphone not available nothing recognized",
        body: [
          "Dictation uses Claude's voice input, so you have to be signed in to Claude Code. The text appears in the input while you speak.",
          {
            head: ["How to start", "How it ends"],
            rows: [
              ["Hold the space bar in the input", "Releasing it inserts the text, [[Esc]] discards it"],
              ["[[Ctrl+Space]] or a click on the microphone", "[[Enter]] sends, [[Ctrl+Space]] stops without sending, [[Esc]] discards"],
            ],
          },
          "If FORGE says **Microphone not available**, allow the access:",
          {
            list: [
              "**Windows:** Settings, Privacy & security, Microphone, access for desktop apps.",
              "**macOS:** Click **Request access** in the message, or allow FORGE in the System Settings under Privacy & Security, Microphone.",
              "**Linux:** Allow FORGE the access in the settings of your system.",
            ],
          },
        ],
      },
    },
    {
      id: "projects",
      de: {
        title: "Mit @ auf ein anderes Projekt verweisen",
        keywords: "@projekt at zeichen klammeraffe erwähnen mention code aus anderem projekt übernehmen projektübergreifend anderes repository lesen",
        body: [
          {
            steps: [
              "Tippe `@` und die ersten Buchstaben des Projektnamens.",
              "Wähle das Projekt mit den Pfeiltasten und [[Enter]] oder [[Tab]].",
              "Schreib deinen Auftrag, zum Beispiel: Übernimm die Anmeldung aus @shop.",
            ],
          },
          "Die KI bekommt den Ordner des Projekts und darf dort lesen. Eingeschaltete Anbieter stehen in derselben Liste, siehe [Arbeit weitergeben](delegation).",
        ],
      },
      en: {
        title: "Refer to another project with @",
        keywords: "@project at sign mention use code from another project cross project read other repository",
        body: [
          {
            steps: [
              "Type `@` and the first letters of the project name.",
              "Choose the project with the arrow keys and [[Enter]] or [[Tab]].",
              "Write your task, for example: Take over the sign-in from @shop.",
            ],
          },
          "The AI gets the folder of the project and may read there. Providers that are switched on are in the same list, see [Hand work on](delegation).",
        ],
      },
    },
    {
      id: "commands",
      de: {
        title: "Slash-Befehle",
        keywords: "slash commands schrägstrich /compact /clear /usage /context /status /mcp /review /btw eigene befehle welche befehle gibt es",
        body: [
          "Tippe `/` am Anfang des Felds. FORGE zeigt passende Befehle, [[Tab]] übernimmt einen.",
          {
            head: ["Befehl", "Wirkung"],
            rows: [
              ["`/clear`", "Startet ein neues Gespräch, das bisherige bleibt in der Liste. `/new` und `/reset` tun dasselbe."],
              ["`/btw`", "Stellt eine Nebenfrage"],
              ["`/usage`", "Zeigt den Verbrauch deines Abos"],
              ["`/context`", "Zeigt, wie voll das Kontextfenster ist"],
              ["`/status`", "Zeigt Programm, Konto, Modell und Session"],
              ["`/mcp`", "Zeigt MCP-Server und ihre Verbindung"],
              ["`/compact`", "Fasst den Verlauf zusammen. Siehe [Sessions](sessions)"],
            ],
          },
          "Dazu kommen die Befehle des Anbieters, der die Session führt, und deine eigenen. Bei Codex sind das `/review` und seine Skills. Eigene Befehle und Skills legst du unter [Erweiterungen](extensions) an.",
        ],
      },
      en: {
        title: "Slash commands",
        keywords: "slash commands /compact /clear /usage /context /status /mcp /review /btw custom commands which commands are there",
        body: [
          "Type `/` at the start of the field. FORGE shows matching commands, [[Tab]] takes one over.",
          {
            head: ["Command", "Effect"],
            rows: [
              ["`/clear`", "Starts a new conversation, the previous one stays in the list. `/new` and `/reset` do the same."],
              ["`/btw`", "Asks a side question"],
              ["`/usage`", "Shows how much of your plan is used"],
              ["`/context`", "Shows how full the context window is"],
              ["`/status`", "Shows program, account, model and session"],
              ["`/mcp`", "Shows MCP servers and their connection"],
              ["`/compact`", "Summarizes the history. See [Sessions](sessions)"],
            ],
          },
          "On top of that come the commands of the provider leading the session, and your own. With Codex these are `/review` and its skills. You create your own commands and skills under [Extensions](extensions).",
        ],
      },
    },
    {
      id: "history",
      de: {
        title: "Frühere Nachrichten und Vorschläge",
        keywords: "letzte nachricht wiederholen pfeil hoch strg+r prompt verlauf suchen vorschlag tab graue schrift nächste nachricht ausschalten vorlagen raute",
        body: [
          {
            list: [
              "**Zurückholen:** [[Pfeil hoch]] im leeren Feld holt frühere Nachrichten dieses Projekts zurück.",
              "**Suchen:** [[Strg+R]] sucht in ihnen. Tippen filtert, [[Enter]] übernimmt, [[Strg+R]] geht weiter.",
              "**Vorschlag:** Nach einem Durchlauf schlägt Claude Code grau vor, was du als Nächstes schreiben könntest. [[Tab]] übernimmt ihn. Ausschalten: **Einstellungen > Sessions > Nächste Nachricht vorschlagen**.",
              "**Vorlagen:** `#` am Anfang listet deine [Prompt-Vorlagen](templates).",
            ],
          },
        ],
      },
      en: {
        title: "Earlier messages and suggestions",
        keywords: "repeat last message arrow up ctrl+r search prompt history suggestion tab grey text next message switch off templates hash",
        body: [
          {
            list: [
              "**Bring back:** [[Arrow up]] in the empty field brings back earlier messages of this project.",
              "**Search:** [[Ctrl+R]] searches them. Typing filters, [[Enter]] takes one over, [[Ctrl+R]] moves on.",
              "**Suggestion:** After a run, Claude Code suggests in gray what you could write next. [[Tab]] takes it over. Switch it off: **Settings > Sessions > Suggest the next message**.",
              "**Templates:** `#` at the start lists your [prompt templates](templates).",
            ],
          },
        ],
      },
    },
    {
      id: "plan",
      de: {
        title: "Erst planen lassen",
        keywords: "plan modus planmodus plan mode nichts ändern nur planen vorher überlegen plan annehmen überarbeiten",
        body: [
          "Mit dem Knopf **Planen** plant die KI nur und ändert keine Dateien. Danach legt sie dir einen Plan vor.",
          {
            list: [
              "**Plan annehmen:** Die KI setzt ihn im Modus deines Profils um.",
              "**Überarbeiten:** Schreib dazu, was anders werden soll, und sende das Feedback.",
            ],
          },
          "Sollen neue Sessions eines Projekts immer so beginnen, schalte in seinen Einstellungen unter **Automatik** den Punkt **Erst planen** ein. Mehr zu Freigaben unter [Rechteprofile](permissions).",
        ],
      },
      en: {
        title: "Let the AI plan first",
        keywords: "plan mode change nothing only plan think first accept plan revise",
        body: [
          "With the button **Plan** the AI only plans and changes no files. It then presents a plan to you.",
          {
            list: [
              "**Accept plan:** The AI carries it out in the mode of your profile.",
              "**Revise:** Write what should be different and send the feedback.",
            ],
          },
          "If new sessions of a project should always start this way, switch on **Plan first** under **Automation** in its settings. More about approvals under [Permission profiles](permissions).",
        ],
      },
    },
  ],
});
