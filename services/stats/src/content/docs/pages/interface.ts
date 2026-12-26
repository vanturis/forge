import { definePage } from "../types";

export default definePage({
  de: {
    title: "Oberfläche",
    lead: "Wo was liegt: Startseite, Navigation, Projektleiste, geteilte Ansicht und eigene Chat-Fenster.",
    keywords: "aufbau bedienung ansicht layout fenster menü überblick ui",
  },
  en: {
    title: "Interface",
    lead: "What is where: home page, navigation, project bar, split view and separate chat windows.",
    keywords: "layout overview window menu views ui user interface",
  },
  sections: [
    {
      id: "home",
      de: {
        title: "Startseite",
        keywords: "start home übersicht wartet auf dich zuletzt bearbeitet schnellstart läuft gerade dashboard freigabe von startseite",
        body: [
          "Die Startseite zeigt, was gerade läuft und was auf dich wartet.",
          {
            head: ["Bereich", "Inhalt"],
            rows: [
              ["**Wartet auf dich**", "Freigaben, Rückfragen und Pläne aller Sessions. Du antwortest direkt hier, ohne den Chat zu öffnen."],
              ["Laufendes", "Arbeitende Sessions, Telefonate, Git-Vorgänge, Dev-Server, Test-Datenbanken und Updates. Erscheint nur, wenn etwas läuft."],
              ["**Zuletzt bearbeitet**", "Bis zu acht Sessions zum Fortsetzen."],
              ["**Schnellstart**", "Temporärer Chat, Ordner importieren, neues Projekt, Repository klonen."],
            ],
          },
          { shot: "start", caption: "Die Startseite: Eine Session wartet auf eine Freigabe, darunter stehen die letzten Sessions." },
        ],
      },
      en: {
        title: "Home page",
        keywords: "start home overview waiting for you recently edited quick start running now dashboard approve from home",
        body: [
          "The home page shows what is running and what is waiting for you.",
          {
            head: ["Area", "Content"],
            rows: [
              ["**Waiting for you**", "Approvals, questions and plans of all sessions. You answer right here, without opening the chat."],
              ["What is running", "Working sessions, calls, Git operations, dev servers, test databases and updates. Only shown when something runs."],
              ["**Recently edited**", "Up to eight sessions to continue."],
              ["**Quick start**", "Temporary chat, import folder, new project, clone repository."],
            ],
          },
          { shot: "start", caption: "The home page: a session waits for an approval, below are the latest sessions." },
        ],
      },
    },
    {
      id: "sidebar",
      de: {
        title: "Navigation links",
        keywords: "entwurf angefangene nachricht seitenleiste sidebar einklappen ausklappen geöffnet punkt farbe grün orange gelb rot bedeutung status session offene projekte menü links verschwunden",
        body: [
          "Oben stehen Start, Projekte, Sessions, Tagesbericht, Erweiterungen und Einstellungen. Darunter listet **Geöffnet** die offenen Projekte mit ihren Sessions. Unten siehst du dein Abo und wie viel davon verbraucht ist.",
          "Eine angefangene Nachricht bleibt dort als **Entwurf** stehen, auch wenn du das Projekt wechselst. Ein Klick öffnet sie wieder. Nach einem Neustart von FORGE ist sie weg.",
          "[[Strg+B]] klappt die Navigation auf eine schmale Leiste mit Icons ein und wieder aus.",
          {
            head: ["Punkt vor der Session", "Bedeutung"],
            rows: [
              ["pulsiert in der Akzentfarbe", "arbeitet, auch im Hintergrund"],
              ["pulsiert gelb", "wartet auf dich"],
              ["gelb", "wartet auf das Ende eines Nutzungslimits"],
              ["grün", "bereit für die nächste Nachricht"],
              ["rot", "Fehler"],
              ["grau", "kein laufender Prozess, lässt sich fortsetzen"],
            ],
          },
          "Die Farben sind die des Farbschemas FORGE, andere Schemata haben eigene.",
        ],
      },
      en: {
        title: "Navigation on the left",
        keywords: "draft unsent message sidebar collapse expand open dot color green orange yellow red meaning status session open projects left menu gone disappeared",
        body: [
          "At the top are Home, Projects, Sessions, Daily report, Extensions and Settings. Below, **Open** lists the open projects with their sessions. At the bottom you see your plan and how much of it is used.",
          "A message you have begun stays there as a **Draft**, also when you switch the project. A click opens it again. After a restart of FORGE it is gone.",
          "[[Ctrl+B]] folds the navigation to a narrow bar with icons and back.",
          {
            head: ["Dot in front of the session", "Meaning"],
            rows: [
              ["pulsing in the accent color", "working, also in the background"],
              ["pulsing yellow", "waiting for you"],
              ["yellow", "waiting for a usage limit to end"],
              ["green", "ready for the next message"],
              ["red", "error"],
              ["gray", "no running process, can be continued"],
            ],
          },
          "The colors are those of the FORGE color scheme, other schemes have their own.",
        ],
      },
    },
    {
      id: "project-bar",
      de: {
        title: "Projektleiste und Bereiche",
        keywords: "tabs reiter bereich wechseln chat agenten git dateien dev-tools wissen einstellungen werkzeugleiste untere leiste terminal öffnen rechte seitenleiste panel ansicht menü reiter fehlt git fehlt",
        body: [
          "Über einem offenen Projekt liegt eine Leiste: links Projekt und Session, rechts der offene Bereich. Ein Klick auf den Bereich öffnet das Menü mit den anderen. Ein Klick auf den Projektnamen öffnet das Menü mit Favorit, Tags und Projekt-Einstellungen.",
          {
            head: ["Bereich", "Mehr dazu"],
            rows: [
              ["**Chat**", "[Sessions](sessions)"],
              ["**Agenten**", "[Parallele Agenten](agents)"],
              ["**Git**", "[Git](git)"],
              ["**Dateien**", "[Dateien](files)"],
              ["**Dev-Tools**", "[Dev-Tools](dev-tools)"],
              ["**Wissen**", "[Projektwissen](knowledge)"],
              ["**Einstellungen**", "[Projekte](projects)"],
            ],
          },
          "[[Strg+1]] bis [[Strg+7]] wechseln zwischen den Bereichen. In einem Projekt ohne Git fehlen Agenten und Git, ein temporärer Chat hat nur den Chat.",
          "Der Knopf **Ansicht** blendet weitere Teile ein und aus:",
          {
            head: ["Eintrag", "Inhalt", "Taste"],
            rows: [
              ["**Werkzeugleiste**", "das Menü der Bereiche", ""],
              ["**Untere Leiste**", "Ausgabe, Dev-Server und Terminals", "[[Strg+J]]"],
              ["**Rechte Seitenleiste**", "Dateien, Änderungen und Aktivität, nur neben dem Chat", "[[Strg+Umschalt+E]]"],
              ["**Ansicht teilen**", "ein weiterer Bereich, siehe [Geteilte Ansicht](interface#split-view)", ""],
            ],
          },
          { note: "Steht bei der rechten Seitenleiste **zu schmal**, mach das Fenster breiter oder klapp die Navigation ein." },
        ],
      },
      en: {
        title: "Project bar and areas",
        keywords: "tabs switch area chat agents git files dev tools knowledge settings toolbar bottom panel open terminal right sidebar view menu tab missing git missing",
        body: [
          "Above an open project is a bar: project and session on the left, the open area on the right. A click on the area opens the menu with the others. A click on the project name opens the menu with favorite, tags and project settings.",
          {
            head: ["Area", "More about it"],
            rows: [
              ["**Chat**", "[Sessions](sessions)"],
              ["**Agents**", "[Parallel agents](agents)"],
              ["**Git**", "[Git](git)"],
              ["**Files**", "[Files](files)"],
              ["**Dev tools**", "[Dev tools](dev-tools)"],
              ["**Knowledge**", "[Project knowledge](knowledge)"],
              ["**Settings**", "[Projects](projects)"],
            ],
          },
          "[[Ctrl+1]] to [[Ctrl+7]] switch between the areas. A project without Git has no Agents and Git, a temporary chat has only the chat.",
          "The **View** button shows and hides further parts:",
          {
            head: ["Entry", "Content", "Key"],
            rows: [
              ["**Toolbar**", "the menu of the areas", ""],
              ["**Bottom panel**", "output, dev server and terminals", "[[Ctrl+J]]"],
              ["**Right sidebar**", "files, changes and activity, only next to the chat", "[[Ctrl+Shift+E]]"],
              ["**Split view**", "another area, see [Split view](interface#split-view)", ""],
            ],
          },
          { note: "If the right sidebar says **too narrow**, widen the window or fold the navigation." },
        ],
      },
    },
    {
      id: "split-view",
      de: {
        title: "Geteilte Ansicht",
        keywords: "split screen nebeneinander mehrere chats sessions gleichzeitig sehen ansicht teilen daneben öffnen raster zwei fenster kein platz teilung aufheben",
        body: [
          "Die geteilte Ansicht zeigt bis zu sechs Sessions nebeneinander, auch aus verschiedenen Projekten und mit verschiedenen Anbietern.",
          {
            list: [
              "**Öffnen:** [[Umschalt]] halten und links eine Session oder ein Projekt anklicken. Oder Rechtsklick und **Daneben öffnen**. Oder **Ansicht > Ansicht teilen**.",
              "**Tauschen:** Am Griff oben in der Mitte eines Bereichs auf einen anderen ziehen.",
              "**Zum Hauptbereich machen:** Reiter und Seitenleisten gehören dann zu diesem Projekt.",
              "**Schließen:** Mit dem Kreuz am Bereich oder für alle mit **Teilung aufheben**. Die Sessions laufen weiter.",
            ],
          },
          "Wie viele Bereiche passen, hängt vom Fenster ab. Jeder braucht mindestens 560 x 430 Pixel. Was nicht passt, kommt wieder, sobald das Fenster groß genug ist.",
          { shot: "split", caption: "Claude Code und Codex nebeneinander, jede Session in ihrem eigenen Projekt." },
        ],
      },
      en: {
        title: "Split view",
        keywords: "split screen side by side several chats sessions at once open beside grid two windows no room unsplit",
        body: [
          "The split view shows up to six sessions side by side, also from different projects and with different providers.",
          {
            list: [
              "**Open:** hold [[Shift]] and click a session or project on the left. Or right-click and **Open beside**. Or **View > Split view**.",
              "**Swap:** drag the grip at the top center of an area onto another one.",
              "**Make main area:** tabs and sidebars then belong to this project.",
              "**Close:** with the cross on the area, or all of them with **Unsplit**. The sessions keep running.",
            ],
          },
          "How many areas fit depends on the window. Each one needs at least 560 x 430 pixels. What does not fit comes back once the window is large enough.",
          { shot: "split", caption: "Claude Code and Codex side by side, each session in its own project." },
        ],
      },
    },
    {
      id: "chat-windows",
      de: {
        title: "Chat in eigenem Fenster",
        keywords: "chat auskoppeln abdocken herausziehen zweiter monitor eigenes fenster chatfenster lösen zurückholen anheften pop out",
        body: [
          "Zieh eine Session aus der Navigation heraus, und sie wird zu einem eigenen Fenster. Das geht auch per Rechtsklick mit **In eigenem Fenster öffnen**.",
          "**Zurückholen** oder das Schließen des Fensters bringt den Chat ins Hauptfenster zurück, auch mit einem angefangenen Text. Die Session läuft dabei weiter.",
          "Mit der Nadel in der Kopfzeile bleibt genau dieses Fenster über anderen Programmen. Schließt du das Hauptfenster, schließen sich auch die Chat-Fenster.",
        ],
      },
      en: {
        title: "Chat in its own window",
        keywords: "detach chat pop out undock drag out second monitor own window chat window bring back pin",
        body: [
          "Drag a session out of the navigation and it becomes a window of its own. You can also right-click it and choose **Open in own window**.",
          "**Bring back** or closing the window returns the chat to the main window, including a text you have started. The session keeps running.",
          "The pin in the header keeps exactly this window above other programs. When you close the main window, the chat windows close too.",
        ],
      },
    },
    {
      id: "window",
      de: {
        title: "Im Vordergrund halten und schließen",
        keywords: "always on top immer oben anpinnen nadel beenden schließen tray infobereich hintergrund weiterlaufen minimieren vor dem schließen alles pushen fragt beim schließen ungepusht",
        body: [
          "**Einstellungen > Allgemein > Im Vordergrund bleiben** hält das Hauptfenster über anderen Programmen. Die Nadel oben macht dasselbe.",
          "Schließt du das Hauptfenster, ist FORGE beendet. Es läuft nicht im Infobereich weiter. Soll eine Session weiterarbeiten, minimiere das Fenster.",
          "Haben Projekte Arbeit, die noch nicht auf GitHub ist, fragt FORGE beim Schließen, ob es sie committen und pushen soll:",
          {
            head: ["Knopf", "Wirkung"],
            rows: [
              ["**Pushen und schließen**", "committet offene Änderungen und pusht alles. Dateien mit Zugangsdaten und Build-Ausgaben bleiben außen vor."],
              ["**Ohne Pushen schließen**", "schließt FORGE, deine Änderungen bleiben auf dem Rechner"],
            ],
          },
          "Abschalten geht unter **Einstellungen > Allgemein > Beim Schließen nach Ungepushtem fragen**.",
        ],
      },
      en: {
        title: "Keep on top and close",
        keywords: "always on top pin quit close tray notification area background keep running minimize push everything before closing asks when closing unpushed",
        body: [
          "**Settings > General > Stay on top** keeps the main window above other programs. The pin at the top does the same.",
          "Closing the main window quits FORGE. It does not keep running in the notification area. If a session should keep working, minimize the window.",
          "If projects have work that is not on GitHub yet, FORGE asks when closing whether to commit and push it:",
          {
            head: ["Button", "Effect"],
            rows: [
              ["**Push and close**", "commits open changes and pushes everything. Files with credentials and build output are left out."],
              ["**Close without pushing**", "closes FORGE, your changes stay on the computer"],
            ],
          },
          "You turn this off under **Settings > General > Ask about unpushed work when closing**.",
        ],
      },
    },
    {
      id: "right-click",
      de: {
        title: "Rechtsklick",
        keywords: "kontextmenü rechte maustaste kopieren einfügen optionen context menu",
        body: [
          "Viele Elemente haben ein eigenes Menü auf der rechten Maustaste: Projekte, Sessions, Nachrichten, Werkzeug-Karten, Commits, Dateien, Vorlagen und Farbschemata. Findest du eine Aktion nicht, probier zuerst den Rechtsklick.",
          "Zu jedem Menü kommen Kopieren und Einfügen, Links öffnen und **Suchen und Befehle** dazu, wo es passt.",
        ],
      },
      en: {
        title: "Right-click",
        keywords: "context menu right mouse button copy paste options kontextmenü",
        body: [
          "Many elements have their own menu on the right mouse button: projects, sessions, messages, tool cards, commits, files, templates and color schemes. If you cannot find an action, try a right-click first.",
          "Every menu also offers copy and paste, opening links and **Search and commands** where they fit.",
        ],
      },
    },
    {
      id: "language",
      de: {
        title: "Sprache ändern",
        keywords: "sprache umstellen deutsch englisch english german language wechseln übersetzen",
        body: [
          "Unter **Einstellungen > Allgemein > Sprache** wählst du Deutsch oder Englisch. Das gilt für die Oberfläche, die Meldungen von FORGE und das Telefon.",
          "FORGE lädt dabei seine Fenster neu. Laufende Sessions arbeiten weiter. In welcher Sprache die KI antwortet, richtet sich nach deinen Nachrichten und deinen [Regeln](rules).",
        ],
      },
      en: {
        title: "Change the language",
        keywords: "switch language english german deutsch sprache translate",
        body: [
          "Under **Settings > General > Language** you choose English or German. It applies to the interface, FORGE's messages and the phone.",
          "FORGE reloads its windows when you switch. Running sessions keep working. The language the AI answers in depends on your messages and your [rules](rules).",
        ],
      },
    },
  ],
});
