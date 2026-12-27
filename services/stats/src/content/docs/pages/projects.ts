import { definePage } from "../types";

export default definePage({
  de: {
    title: "Projekte",
    lead: "Ein Projekt ist ein Ordner auf deinem Rechner. Hier steht, wie du Projekte anlegst, ordnest, einstellst und wieder entfernst.",
    keywords: "projekt ordner repository workspace verwalten projektliste",
  },
  en: {
    title: "Projects",
    lead: "A project is a folder on your computer. This page shows how to add, organize, configure and remove projects.",
    keywords: "project folder repository workspace manage project list",
  },
  sections: [
    {
      id: "add",
      de: {
        title: "Projekt hinzufügen",
        keywords: "neues projekt anlegen erstellen importieren vorhandenen ordner öffnen repository klonen clone github url create import add projekt ist bereits vorhanden",
        body: [
          {
            steps: [
              "Öffne in der Seitenleiste **Projekte**.",
              "Klicke oben auf **Neu**, **Klonen** oder **Ordner öffnen**. Alle drei öffnen denselben Dialog **Projekt hinzufügen**.",
              "Fülle den passenden Reiter aus und bestätige.",
            ],
          },
          {
            head: ["Reiter", "Was passiert"],
            rows: [
              ["**Ordner importieren**", "Ein vorhandener Ordner wird zum Projekt. FORGE verschiebt und ändert darin nichts. Liegt schon ein Repository darin, arbeitet das Projekt mit Git."],
              ["**Neu anlegen**", "FORGE legt einen leeren Ordner mit diesem Namen an, auf Wunsch mit Git-Repository. Struktur, README und Konfiguration erstellt die KI in der ersten Session."],
              ["**Repository klonen**", "Nach der Anmeldung bei GitHub wählst du ein eigenes Repository aus der Liste. Für alle anderen gibst du die URL ein: `https://`, `ssh://` oder `git@host:pfad`."],
            ],
          },
          "Beim Anlegen und Importieren kannst du mit **Repository auf GitHub anlegen** gleich ein privates oder öffentliches Repository erstellen. Dafür musst du [bei GitHub angemeldet](github) sein. Hat ein importierter Ordner schon ein Remote `origin`, bleibt es dabei.",
          { note: "Lege unter **Einstellungen > Allgemein** einen **Ordner für neue Projekte** fest. FORGE legt neue und geklonte Projekte dann dort an und zeigt dir Ordner, die noch kein Projekt sind." },
          "Ein Ordner kann nur einmal Projekt sein. Meldet FORGE „Projekt ist bereits vorhanden“, steht er schon in der Liste.",
        ],
      },
      en: {
        title: "Add a project",
        keywords: "new project create import existing folder open clone repository github url projekt anlegen klonen project already exists",
        body: [
          {
            steps: [
              "Open **Projects** in the sidebar.",
              "Click **New**, **Clone** or **Open folder** at the top. All three open the same dialog, **Add project**.",
              "Fill in the matching tab and confirm.",
            ],
          },
          {
            head: ["Tab", "What happens"],
            rows: [
              ["**Import folder**", "An existing folder becomes a project. FORGE moves and changes nothing in it. If it already holds a repository, the project works with Git."],
              ["**Create new**", "FORGE creates an empty folder with this name, with a Git repository if you want. The AI sets up structure, README and configuration in the first session."],
              ["**Clone repository**", "Once you are signed in to GitHub, pick one of your own repositories from the list. For all others enter the URL: `https://`, `ssh://` or `git@host:path`."],
            ],
          },
          "When you create or import a project, **Create repository on GitHub** also makes a private or public repository. This requires being [signed in to GitHub](github). If an imported folder already has a remote `origin`, it stays.",
          { note: "Set a **Folder for new projects** under **Settings > General**. FORGE then creates new and cloned projects there and shows you folders that are no project yet." },
          "A folder can be a project only once. If FORGE says “Project already exists”, it is already in the list.",
        ],
      },
    },
    {
      id: "without-git",
      de: {
        title: "Projekte ohne Git",
        keywords: "git ausschalten abschalten kein git ohne versionsverwaltung git deaktivieren mit git arbeiten agenten fehlen git reiter fehlt",
        body: [
          "Ein Projekt braucht kein Git. Wähle beim Hinzufügen **Ohne Git** oder schalte es später aus: **Projekt-Einstellungen > Allgemein > Mit Git arbeiten**.",
          {
            list: [
              "Die Bereiche **Agenten** und **Git** verschwinden, und die KI verwendet in diesem Projekt kein Git.",
              "Automatisch committen, pushen, zusammenführen und **Commits nur nach Prüfung** gehen aus.",
              "Ein vorhandener `.git`-Ordner bleibt unverändert.",
            ],
          },
          "Schaltest du Git wieder ein und es gibt noch kein Repository, legst du es im Bereich **Git** mit **Repository initialisieren** an.",
          { note: "Einen Ordner, der schon ein Git-Repository ist, kannst du nur mit Git importieren. Solange das Projekt noch [Agenten](agents) hat, lässt sich Git nicht ausschalten: Schließe sie zuerst ab." },
        ],
      },
      en: {
        title: "Projects without Git",
        keywords: "turn off git disable git no git without version control use git agents missing git tab missing",
        body: [
          "A project does not need Git. Choose **Without Git** when adding it, or switch it off later: **Project settings > General > Use Git**.",
          {
            list: [
              "The **Agents** and **Git** areas disappear, and the AI does not use Git in this project.",
              "Automatic commit, push and merge and **Commits only after review** are turned off.",
              "An existing `.git` folder stays unchanged.",
            ],
          },
          "If you switch Git back on and there is no repository yet, create it in the **Git** area with **Initialize repository**.",
          { note: "A folder that already is a Git repository can only be imported with Git. While the project still has [agents](agents), Git cannot be switched off: finish them first." },
        ],
      },
    },
    {
      id: "find",
      de: {
        title: "Projekte finden, Favoriten und Menü",
        keywords: "favorit stern anheften suchen filtern projektliste sortieren rechtsklick projektkarte pfad kopieren explorer mit änderungen",
        body: [
          "Das Suchfeld unter **Projekte** findet Name, Pfad, Gruppe, Branch, Tag und Technologie. Der Filter daneben zeigt nur **Favoriten**, Projekte **Mit Änderungen** oder solche, bei denen der **Ordner fehlt**.",
          "Jede Karte zeigt Branch, offene Änderungen, das Rechteprofil, die Tags und die Agenten des Projekts. Ein Rechtsklick öffnet das Menü:",
          {
            list: [
              "**Neue Session** und **Letzte Session öffnen**",
              "**Zu Favoriten** oder **Aus Favoriten entfernen**",
              "**Mit Server abgleichen**: prüft, ob es auf dem Server neue Commits gibt",
              "**Tagesbericht**, **Projektwissen ausschalten** und **Projekteinstellungen**",
              "**Im Explorer zeigen** (unter macOS im Finder) und **Pfad kopieren**",
              "**Entfernen oder löschen**",
            ],
          },
        ],
      },
      en: {
        title: "Find projects, favorites and the menu",
        keywords: "favorite star pin search filter project list right-click project card copy path explorer finder with changes",
        body: [
          "The search field under **Projects** finds name, path, group, branch, tag and technology. The filter next to it shows only **Favorites**, projects **With changes** or those with **Folder missing**.",
          "Each card shows the branch, open changes, the permission profile, the tags and the agents of the project. A right-click opens the menu:",
          {
            list: [
              "**New session** and **Open last session**",
              "**Add to favorites** or **Remove from favorites**",
              "**Compare with server**: checks whether the server has new commits",
              "**Daily report**, **Turn off project knowledge** and **Project settings**",
              "**Show in Explorer** (Finder on macOS) and **Copy path**",
              "**Remove or delete**",
            ],
          },
        ],
      },
    },
    {
      id: "groups",
      de: {
        title: "Gruppen und Gruppenordner",
        keywords: "gruppe kunde kategorie projekte sortieren ordnen gruppenordner verschieben unterordner umbenennen auflösen einsortieren",
        body: [
          "Gruppen ordnen die Projektliste, zum Beispiel nach Kunden. Ein Projekt ist in höchstens einer Gruppe.",
          {
            steps: [
              "Klicke unter **Projekte** auf **Gruppe erstellen** und gib einen Namen ein.",
              "Wähle Projekte aus. Ohne Auswahl bleibt die Gruppe leer, und du ziehst die Projekte mit der Maus hinein.",
            ],
          },
          "Liegt der Ordner eines Projekts im Ordner für neue Projekte, bietet FORGE an, ihn in einen Ordner mit dem Namen der Gruppe zu verschieben. Mit **Verschieben** passt FORGE den Pfad an, mit **Nur Gruppe ändern** bleibt der Ordner, wo er ist.",
          "Das Menü neben dem Gruppennamen bietet **Nur diese Gruppe zeigen**, **Projekte hinzufügen**, **Ordner in Gruppenordner verschieben**, **Gruppe umbenennen** und **Gruppe auflösen**. Beim Auflösen bleiben alle Projekte erhalten.",
          { note: "Ein Ordner lässt sich nicht verschieben, solange im Projekt eine Session oder der Dev-Server läuft, es noch Agenten hat oder am Ziel schon ein Ordner mit diesem Namen liegt. FORGE zeigt den Grund an." },
        ],
      },
      en: {
        title: "Groups and group folders",
        keywords: "group client category sort organize projects group folder move subfolder rename dissolve",
        body: [
          "Groups organize the project list, for example by client. A project is in one group at most.",
          {
            steps: [
              "Click **Create group** under **Projects** and enter a name.",
              "Pick projects. Without a pick the group stays empty and you drag projects into it with the mouse.",
            ],
          },
          "If a project's folder is in the folder for new projects, FORGE offers to move it into a folder named after the group. With **Move** FORGE updates the path, with **Only change group** the folder stays where it is.",
          "The menu next to the group name offers **Show only this group**, **Add projects**, **Move folders into the group folder**, **Rename group** and **Dissolve group**. Dissolving a group keeps all its projects.",
          { note: "A folder cannot be moved while a session or the dev server runs in the project, while it still has agents, or if the target already holds a folder of that name. FORGE shows the reason." },
        ],
      },
    },
    {
      id: "settings",
      de: {
        title: "Projekt-Einstellungen",
        keywords: "projekt umbenennen name ändern modell pro projekt aufwand standard profil testbefehl remote agenten ausschalten keine parallelen agenten eigene tags",
        body: [
          "Öffne im Projekt den Reiter **Einstellungen**. Alles dort gilt nur für dieses Projekt.",
          {
            head: ["Bereich", "Inhalt"],
            rows: [
              ["**Allgemein**", "Name, Gruppe, Modell und Aufwand für neue Sessions (je Anbieter), Git und die Adresse des Remotes, parallele Agenten, Testbefehl."],
              ["**Berechtigungen**", "Das [Rechteprofil](permissions). Es gilt sofort, auch für laufende Sessions."],
              ["**Automatik**", "Testen, committen, pushen und mehr. Siehe [Automatik und Tags](automation). Dort legst du auch eigene Tags an, die nur zur Ordnung dienen."],
              ["**Regeln**", "`CLAUDE.md` und `AGENTS.md` des Projekts. Siehe [Regeln](rules)."],
              ["**Entfernen**", "Projekt aus FORGE nehmen oder ganz löschen."],
            ],
          },
          "Der Name gilt nur in FORGE, der Ordner behält seinen Namen. Lässt du Modell oder Aufwand leer, gilt die globale Einstellung.",
          "**Keine parallelen Agenten** verhindert, dass die KI hier Agenten startet. Bestehende Agenten laufen bis zum Abschluss weiter.",
        ],
      },
      en: {
        title: "Project settings",
        keywords: "rename project change name model per project effort default profile test command remote turn off agents no parallel agents custom tags",
        body: [
          "Open the **Settings** tab in the project. Everything there applies to this project only.",
          {
            head: ["Section", "Contents"],
            rows: [
              ["**General**", "Name, group, model and effort for new sessions (per provider), Git and the address of the remote, parallel agents, test command."],
              ["**Permissions**", "The [permission profile](permissions). It applies immediately, also to running sessions."],
              ["**Automation**", "Test, commit, push and more. See [Automation and tags](automation). You also add custom tags there, which only help you organize."],
              ["**Rules**", "The project's `CLAUDE.md` and `AGENTS.md`. See [Rules](rules)."],
              ["**Remove**", "Take the project out of FORGE or delete it entirely."],
            ],
          },
          "The name applies in FORGE only, the folder keeps its name. If you leave model or effort empty, the global setting applies.",
          "**No parallel agents** stops the AI from starting agents here. Existing agents keep running until you finish them.",
        ],
      },
    },
    {
      id: "missing-folder",
      de: {
        title: "Ordner verschoben oder nicht erfasst",
        keywords: "projektordner fehlt ordner umbenannt verschoben existiert nicht mehr pfad ändern neu festlegen nicht erfasst ordner anzeigen",
        body: [
          "Hast du einen Projektordner außerhalb von FORGE verschoben oder umbenannt, zeigt die Karte **Ordner fehlt**. Sessions und Git sind dann gesperrt.",
          {
            steps: [
              "Klicke mit der rechten Maustaste auf das Projekt und wähle **Ordner neu festlegen**.",
              "Wähle den neuen Ordner. Hat FORGE einen passenden gefunden, steht er unter **Gefunden**.",
              "Klicke auf **Übernehmen**. Sessions und Claude-Verläufe ziehen mit.",
            ],
          },
          "Unter der Projektliste stehen im Abschnitt **Nicht erfasst** die Ordner aus dem Ordner für neue Projekte und den Gruppenordnern, die noch kein Projekt sind. **Als Projekt hinzufügen** übernimmt sie, **Ausblenden** nimmt sie aus der Liste.",
        ],
      },
      en: {
        title: "Folder moved or not added",
        keywords: "project folder missing renamed moved no longer exists change path set again untracked folders not added",
        body: [
          "If you moved or renamed a project folder outside FORGE, its card shows **Folder missing**. Sessions and Git are then disabled.",
          {
            steps: [
              "Right-click the project and choose **Set folder again**.",
              "Choose the new folder. If FORGE found a matching one, it is listed under **Found**.",
              "Click **Apply**. Sessions and Claude histories move along.",
            ],
          },
          "Below the project list, the section **Not added** shows folders in the folder for new projects and in the group folders that are no project yet. **Add as project** adds them, **Hide** takes them off the list.",
        ],
      },
    },
    {
      id: "remove",
      de: {
        title: "Projekt entfernen oder löschen",
        keywords: "projekt löschen entfernen ordner löschen github repository löschen delete_repo berechtigung was bleibt daten weg",
        body: [
          "Wähle im Menü des Projekts **Entfernen oder löschen** oder öffne **Projekt-Einstellungen > Entfernen**.",
          "Ohne weitere Auswahl verschwinden nur der Eintrag und die Session-Historie in FORGE. Der Ordner auf deiner Festplatte und das Repository auf GitHub bleiben.",
          {
            head: ["Auswahl", "Folge"],
            rows: [
              ["**Lokalen Ordner löschen**", "Löscht den Ordner mit allen Dateien. Worktrees der Agenten werden mit gelöscht."],
              ["**Repository auf GitHub löschen**", "Löscht Code, Issues und Pull Requests auf GitHub. GitHub verlangt dafür einmalig die Berechtigung `delete_repo`, die du im Browser erteilst."],
            ],
          },
          { warn: "Beides lässt sich nicht rückgängig machen." },
          "Manche Ordner löscht FORGE nie: Laufwerke, dein Benutzerverzeichnis, Systemordner und Ordner, in denen weitere Projekte liegen.",
        ],
      },
      en: {
        title: "Remove or delete a project",
        keywords: "delete project remove folder delete github repository delete_repo permission what stays data gone",
        body: [
          "Choose **Remove or delete** in the project's menu, or open **Project settings > Remove**.",
          "Without further selection only the entry and the session history in FORGE go away. The folder on your disk and the repository on GitHub stay.",
          {
            head: ["Selection", "Result"],
            rows: [
              ["**Delete local folder**", "Deletes the folder with all its files. Worktrees of the agents are deleted too."],
              ["**Delete repository on GitHub**", "Deletes code, issues and pull requests on GitHub. GitHub asks once for the `delete_repo` permission, which you grant in the browser."],
            ],
          },
          { warn: "Neither can be undone." },
          "FORGE never deletes some folders: drives, your home directory, system folders and folders that contain other projects.",
        ],
      },
    },
    {
      id: "ask-the-ai",
      de: {
        title: "Projekte per Chat verwalten",
        keywords: "ki claude projekt anlegen lassen sprachbefehl automatisch manage_projects gruppe per chat umbenennen klonen lassen",
        body: [
          "Du kannst die KI in jeder Session bitten, Projekte anzulegen und zu ordnen. Das geht mit Claude Code, Codex und Antigravity.",
          { code: "Leg ein Projekt shop-api in der Gruppe Kunde A an, mit privatem GitHub-Repository." },
          "Möglich sind: anlegen, importieren, klonen, umbenennen, in Gruppen einordnen, Favorit setzen, Rechteprofil, Modell, Befehle und Git ändern, Gruppen verwalten und einen verschobenen Ordner neu festlegen.",
          "Soll die KI ein Projekt entfernen, fragt FORGE dich vorher immer selbst, in jedem Rechteprofil. Das Projekt der laufenden Session kann sie nicht entfernen.",
        ],
      },
      en: {
        title: "Manage projects in the chat",
        keywords: "ask ai claude create project manage_projects group by chat rename clone automatically",
        body: [
          "In any session you can ask the AI to create and organize projects. This works with Claude Code, Codex and Antigravity.",
          { code: "Create a project shop-api in the group Client A, with a private GitHub repository." },
          "It can create, import, clone, rename, put projects into groups, set favorites, change permission profile, model, commands and Git, manage groups and set the folder of a moved project.",
          "If the AI is to remove a project, FORGE always asks you first, in every permission profile. It cannot remove the project of the running session.",
        ],
      },
    },
  ],
});
