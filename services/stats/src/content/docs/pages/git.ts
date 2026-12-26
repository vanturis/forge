import { definePage } from "../types";

export default definePage({
  de: {
    title: "Git",
    lead: "Änderungen ansehen, ausgewählte Dateien committen, Branches wechseln, pushen und zu einem früheren Stand zurückgehen.",
    keywords: "git versionsverwaltung commit branch diff push pull",
  },
  en: {
    title: "Git",
    lead: "View changes, commit chosen files, switch branches, push, and go back to an earlier state.",
    keywords: "git version control commit branch diff push pull",
  },
  sections: [
    {
      id: "overview",
      de: {
        title: "Der Bereich Git",
        keywords: "git reiter öffnen kein git-repository repository initialisieren git init einrichten übersicht",
        body: [
          "Öffne im Projekt den Bereich **Git**. Oben stehen der Branch, sein Abstand zum Server und ein Knopf für den nächsten Schritt: **Push**, **Pull**, **Abrufen** oder **Veröffentlichen**. Alles andere liegt im Menü mit den drei Punkten. Links wechselst du zwischen **Änderungen**, **Verlauf** und **Branches**. Rechts steht der Diff einer Datei oder der gewählte Commit.",
          { shot: "git", caption: "Links der Verlauf, rechts ein Commit mit seinen Dateien und dem Diff." },
          "Steht dort **Kein Git-Repository**, legt **Repository initialisieren** eines an. Fehlt der Bereich ganz, arbeitet das Projekt [ohne Git](projects#without-git).",
          "Neben dem Chat zeigt die rechte Seitenleiste unter **Änderungen** dieselben Dateien und das Feld zum Committen.",
          { note: "Git gehört unter Windows zum Installer von FORGE. Unter macOS und Linux nimmt FORGE das Git deines Systems." },
        ],
      },
      en: {
        title: "The Git area",
        keywords: "open git tab not a git repository initialize repository git init set up overview",
        body: [
          "Open the **Git** area in the project. At the top are the branch, how far it is from the server, and one button for the next step: **Push**, **Pull**, **Fetch** or **Publish**. Everything else is in the three-dot menu. On the left you switch between **Changes**, **History** and **Branches**. The right side shows the diff of a file or the chosen commit.",
          { shot: "git", caption: "The history on the left, a commit with its files and diff on the right." },
          "If it says **Not a Git repository**, **Initialize repository** creates one. If the area is missing entirely, the project works [without Git](projects#without-git).",
          "Next to the chat, the right sidebar shows the same files and the commit field under **Changes**.",
          { note: "On Windows, Git comes with the FORGE installer. On macOS and Linux FORGE uses the Git of your system." },
        ],
      },
    },
    {
      id: "changes",
      de: {
        title: "Änderungen und Diffs ansehen",
        keywords: "was hat die ki geändert diff anzeigen geänderte dateien vergleichen untracked neu gelöscht umbenannt buchstabe m a u d r",
        body: [
          "Unter **Änderungen** stehen alle Dateien, die vom letzten Commit abweichen. Ein Klick zeigt den Diff. Ein Rechtsklick kopiert den Pfad oder öffnet die Datei.",
          {
            head: ["Zeichen", "Bedeutung"],
            rows: [
              ["`M`", "geändert"],
              ["`A`", "neu, schon für Git vorgemerkt"],
              ["`U`", "neu, noch nicht versioniert"],
              ["`D`", "gelöscht"],
              ["`R`", "umbenannt"],
              ["`T`", "Typ geändert"],
              ["`!`", "Konflikt"],
            ],
          },
          "Sehr lange Diffs kürzt FORGE auf 5.000 Zeilen. Für Binärdateien gibt es keinen Diff.",
        ],
      },
      en: {
        title: "View changes and diffs",
        keywords: "what did the ai change show diff changed files compare untracked new deleted renamed letter m a u d r",
        body: [
          "**Changes** lists all files that differ from the last commit. A click shows the diff. A right-click copies the path or opens the file.",
          {
            head: ["Letter", "Meaning"],
            rows: [
              ["`M`", "modified"],
              ["`A`", "added, already staged"],
              ["`U`", "new, untracked"],
              ["`D`", "deleted"],
              ["`R`", "renamed"],
              ["`T`", "type changed"],
              ["`!`", "conflict"],
            ],
          },
          "FORGE truncates very long diffs to 5,000 lines. Binary files have no diff.",
        ],
      },
    },
    {
      id: "commit",
      de: {
        title: "Committen",
        keywords: "commit erstellen dateien auswählen nur bestimmte dateien committen nachricht schreiben strg enter stagen vormerken änderungen speichern",
        body: [
          {
            steps: [
              "Öffne **Änderungen** und setze Haken bei den Dateien, die in den Commit sollen. **Alle auswählen** nimmt alle.",
              "Schreib eine Nachricht oder lass sie mit dem Stern-Symbol im Feld von der KI schreiben.",
              "Klicke auf **Commit erstellen** oder drücke [[Strg+Enter]].",
              "Prüfe im Fenster **Commit prüfen** Nachricht und Dateien und bestätige mit **Committen**.",
            ],
          },
          "FORGE committet genau die ausgewählten Dateien mit ihrem aktuellen Inhalt. Andere Änderungen bleiben unberührt, auch wenn sie schon vorgemerkt sind. Gepusht wird dabei nichts.",
          "Soll FORGE nach jedem Durchlauf selbst committen, schalte es unter [Automatik](automation) ein. Name und E-Mail im Commit stellst du bei [GitHub](github) ein.",
        ],
      },
      en: {
        title: "Commit",
        keywords: "create commit select files commit only certain files write message ctrl enter stage save changes",
        body: [
          {
            steps: [
              "Open **Changes** and tick the files that belong in the commit. **Select all** takes all of them.",
              "Write a message, or let the AI write it with the sparkle icon in the field.",
              "Click **Create commit** or press [[Ctrl+Enter]].",
              "Check message and files in the **Review commit** window and confirm with **Commit**.",
            ],
          },
          "FORGE commits exactly the selected files with their current content. Other changes stay untouched, even if they are already staged. Nothing is pushed.",
          "If FORGE should commit by itself after every run, switch that on under [Automation](automation). You set the name and email in the commit under [GitHub](github).",
        ],
      },
    },
    {
      id: "ai-message",
      de: {
        title: "Commit-Nachricht von der KI",
        keywords: "commit message generieren ki schreibt nachricht automatisch wer schreibt commit nachricht sprache stil commit-nachricht nicht erzeugt",
        body: [
          "Das Stern-Symbol im Feld **Commit-Nachricht** erzeugt eine Nachricht aus dem Diff der ausgewählten Dateien. Ohne Auswahl nimmt FORGE alle Änderungen. Du kannst den Text vor dem Commit ändern.",
          "Welcher Anbieter schreibt, steht unter **Einstellungen > Anbieter > Schreibt kurze Texte**. Automatisch heißt: Claude Code, sonst wer angemeldet ist.",
          "FORGE gibt der KI die letzten Commit-Titel mit, damit der Stil passt. Den Inhalt sensibler Dateien schickt es nicht mit und nennt dir, welche es ausgelassen hat.",
        ],
      },
      en: {
        title: "Commit message by the AI",
        keywords: "generate commit message ai writes message automatically who writes style commit message not generated",
        body: [
          "The sparkle icon in the **Commit message** field creates a message from the diff of the selected files. Without a selection FORGE uses all changes. You can edit the text before the commit.",
          "Which provider writes it is set under **Settings > Providers > Writes short texts**. Automatic means: Claude Code, otherwise whoever is signed in.",
          "FORGE gives the AI your latest commit titles so the style fits. It does not send the content of sensitive files and tells you which ones it left out.",
        ],
      },
    },
    {
      id: "sensitive-files",
      de: {
        title: "Schutz vor sensiblen Dateien",
        keywords: ".env committen geheimnis passwort schlüssel key credentials trotzdem committen sensible datei build-artefakt node_modules warnung",
        body: [
          "Vor dem Commit prüft FORGE die Dateinamen und fragt **Trotzdem committen?**, wenn etwas davon dabei ist:",
          {
            list: [
              "Zugangsdaten: `.env`-Dateien, Schlüssel und Zertifikate (`.pem`, `.key`, `.pfx`, `id_rsa`), `credentials.json`, `secrets.yaml`, `.npmrc`, `.netrc`",
              "Erzeugte Dateien in `node_modules`, `dist`, `build`, `target`, `.next`, `out`, `coverage`",
            ],
          },
          "Vorlagen wie `.env.example` sind erlaubt. Automatische Commits lassen all diese Dateien immer weg.",
          { warn: "FORGE prüft nur Namen und Pfade, nicht den Inhalt. Ein Schlüssel mitten im Code fällt dabei nicht auf." },
        ],
      },
      en: {
        title: "Protection against sensitive files",
        keywords: "commit .env secret password key credentials commit anyway sensitive file build artifact node_modules warning",
        body: [
          "Before a commit FORGE checks the file names and asks **Commit anyway?** if any of these are included:",
          {
            list: [
              "Credentials: `.env` files, keys and certificates (`.pem`, `.key`, `.pfx`, `id_rsa`), `credentials.json`, `secrets.yaml`, `.npmrc`, `.netrc`",
              "Generated files in `node_modules`, `dist`, `build`, `target`, `.next`, `out`, `coverage`",
            ],
          },
          "Templates such as `.env.example` are allowed. Automatic commits always leave all of these files out.",
          { warn: "FORGE checks names and paths only, not the content. It does not notice a key in the middle of your code." },
        ],
      },
    },
    {
      id: "history",
      de: {
        title: "Verlauf, Graph und Tags",
        keywords: "git log commits ansehen verlauf suchen nach autor filtern commit hash kopieren graph tags version wer hat was geändert",
        body: [
          "**Verlauf** zeigt die letzten 200 Commits mit dem Graphen der Branches. Klicke auf einen Commit, um rechts seine Beschreibung, Dateien und Diffs zu sehen.",
          "**Commits durchsuchen** findet Titel, Autor, Hash, Branch und Tag. Haben mehrere Personen committet, filterst du daneben nach Autor. Beim Suchen und Filtern ist der Graph ausgeblendet.",
          "Ein Rechtsklick auf einen Commit bietet **Hash kopieren**, **Nachricht kopieren** und **Wiederherstellen**. Die Tags dieser Commits stehen unter **Branches**.",
        ],
      },
      en: {
        title: "History, graph and tags",
        keywords: "git log view commits search history filter by author copy commit hash graph tags version who changed what",
        body: [
          "**History** shows the last 200 commits with the graph of the branches. Click a commit to see its description, files and diffs on the right.",
          "**Search commits** finds title, author, hash, branch and tag. If several people committed, you filter by author next to it. The graph is hidden while you search or filter.",
          "A right-click on a commit offers **Copy hash**, **Copy message** and **Restore**. The tags of these commits are listed under **Branches**.",
        ],
      },
    },
    {
      id: "branches",
      de: {
        title: "Branches anlegen, wechseln und löschen",
        keywords: "neuer branch erstellen checkout wechseln branch löschen feature branch lokaler branch origin branch nicht gelöscht nicht gemergt",
        body: [
          "Klicke oben auf den Namen des Branches, um zu wechseln oder mit **Neuer Branch …** einen anzulegen. Er beginnt beim aktuellen Stand, offene Änderungen kommen mit.",
          "**Branches** listet lokale Branches und die, die es nur auf `origin` gibt. Dort löschst du auch.",
          {
            list: [
              "FORGE löscht nur den lokalen Branch. Auf GitHub bleibt er.",
              "Den aktuellen Branch, `main`, `master` und den Standard-Branch des Repositorys löscht FORGE nicht.",
              "Ist ein Branch in einem Worktree ausgecheckt, schließe zuerst den [Agenten](agents) ab.",
            ],
          },
          { warn: "Hat der Branch Commits, die in keinem anderen sind, fragt FORGE ein zweites Mal. Mit **Trotzdem löschen** gehen sie verloren." },
        ],
      },
      en: {
        title: "Create, switch and delete branches",
        keywords: "new branch create checkout switch delete branch feature branch local branch origin branch not deleted not merged",
        body: [
          "Click the name of the branch at the top to switch, or create one with **New branch …**. It starts from the current state, open changes come along.",
          "**Branches** lists local branches and those that exist only on `origin`. You also delete there.",
          {
            list: [
              "FORGE deletes the local branch only. It stays on GitHub.",
              "FORGE does not delete the current branch, `main`, `master` or the default branch of the repository.",
              "If a branch is checked out in a worktree, finish the [agent](agents) first.",
            ],
          },
          { warn: "If the branch has commits that are in no other branch, FORGE asks a second time. **Delete anyway** loses them." },
        ],
      },
    },
    {
      id: "push-pull",
      de: {
        title: "Push, Pull und Abrufen",
        keywords: "pushen pullen fetch hochladen herunterladen github aktualisieren push fehlgeschlagen rejected non-fast-forward rebase kein remote origin alles pushen ungepusht",
        body: [
          {
            head: ["Schritt", "Wirkung"],
            rows: [
              ["**Abrufen**", "Holt den Stand des Servers, ohne deine Dateien zu ändern."],
              ["**Pull**", "Übernimmt neue Commits. Eigene Commits setzt FORGE per Rebase obendrauf."],
              ["**Push**", "Übernimmt zuerst neue Commits vom Server und pusht dann den aktuellen Branch. Nie mit Force."],
              ["**Veröffentlichen**", "Steht dort, solange es kein Remote gibt, und legt ein Repository auf [GitHub](github) an."],
            ],
          },
          "Der Knopf oben zeigt immer den Schritt, der gerade ansteht. Die anderen findest du im Menü mit den drei Punkten, dort auch **Pull Request erstellen …**.",
          "Offene Änderungen legt FORGE bei Pull und Push kurz beiseite und holt sie danach zurück.",
          "**Alles auf GitHub pushen** in der [Suche](search) committet und pusht die offene Arbeit aller Projekte auf einmal.",
          "Die Adresse des Remotes änderst du im Menü mit den drei Punkten unter **Remote-Adresse …**, auch zwischen HTTPS und SSH. Für SSH braucht dein Rechner einen Schlüssel, der beim Anbieter hinterlegt ist.",
        ],
      },
      en: {
        title: "Push, pull and fetch",
        keywords: "upload download github update push failed rejected non-fast-forward rebase no remote origin push everything unpushed",
        body: [
          {
            head: ["Step", "Effect"],
            rows: [
              ["**Fetch**", "Gets the state of the server without changing your files."],
              ["**Pull**", "Takes over new commits. FORGE puts your own commits on top by rebase."],
              ["**Push**", "Takes over new commits from the server first, then pushes the current branch. Never with force."],
              ["**Publish**", "Shown as long as there is no remote. Creates a repository on [GitHub](github)."],
            ],
          },
          "The button at the top always shows the step that is due. The others are in the three-dot menu, along with **Create pull request …**.",
          "During pull and push FORGE puts open changes aside for a moment and brings them back afterwards.",
          "**Push everything to GitHub** in the [search](search) commits and pushes the open work of all projects at once.",
          "You change the address of the remote in the three-dot menu under **Remote address …**, also between HTTPS and SSH. SSH needs a key on your computer that is added at the provider.",
        ],
      },
    },
    {
      id: "new-state",
      de: {
        title: "Neuer Stand auf dem Server",
        keywords: "neuer stand auf origin mit server abgleichen andere pc kollege gepusht rebase oder merge auf server stand zurücksetzen reset lokale änderungen verwerfen",
        body: [
          "Öffnest du ein Projekt nach dem Start von FORGE zum ersten Mal, vergleicht FORGE den Branch mit dem Server. Gibt es dort neue Commits, fragt es, wie es weitergeht:",
          {
            head: ["Auswahl", "Wirkung"],
            rows: [
              ["**Übernehmen, eigene Arbeit obendrauf**", "Deine Commits kommen per Rebase auf den neuen Stand, offene Änderungen bleiben erhalten."],
              ["**Zusammenführen per Merge**", "Deine Commits bleiben unverändert, ein Merge-Commit verbindet beide Stände."],
              ["**Auf den Stand vom Server zurücksetzen**", "Offene Änderungen kommen in den Git-Stash, ungepushte Commits auf einen Branch `forge-backup/…`. Danach entspricht der Branch dem Server."],
            ],
          },
          "Mit **Später** machst du ohne Übernahme weiter. Selbst prüfen kannst du jederzeit: Rechtsklick auf das Projekt, **Mit Server abgleichen**.",
        ],
      },
      en: {
        title: "New state on the server",
        keywords: "new state on origin compare with server other computer colleague pushed rebase or merge reset to server state discard local changes",
        body: [
          "The first time you open a project after starting FORGE, FORGE compares the branch with the server. If there are new commits, it asks how to continue:",
          {
            head: ["Choice", "Effect"],
            rows: [
              ["**Take over, own work on top**", "Your commits go on top of the new state by rebase, open changes are kept."],
              ["**Combine with a merge**", "Your commits stay as they are, a merge commit joins both states."],
              ["**Reset to the server's state**", "Open changes go into the Git stash, unpushed commits onto a branch `forge-backup/…`. Afterwards the branch matches the server."],
            ],
          },
          "**Later** continues without taking anything over. You can check at any time yourself: right-click the project, **Compare with server**.",
        ],
      },
    },
    {
      id: "conflicts",
      de: {
        title: "Konflikte lösen",
        keywords: "merge konflikt rebase konflikt lösen conflict commits gesperrt konflikte mit dem remote ki löst konflikt rebase oder merge noch nicht abgeschlossen",
        body: [
          "Lassen sich dein Stand und der vom Server beim Pull oder Push nicht automatisch zusammenführen, bricht FORGE den Versuch ab. Dann startet es eine neue Session, in der die KI die Stände zusammenführt. Sie fragt nach, wenn etwas unklar ist.",
          "Dateien mit offenem Konflikt tragen unter **Änderungen** ein `!`. Solange es welche gibt, sind Commits gesperrt. Löse sie selbst in deinem Editor oder bitte die KI darum.",
          "Meldet FORGE, dass ein Rebase oder Merge noch nicht abgeschlossen ist, hast du ihn außerhalb begonnen. Beende ihn oder brich ihn ab, zum Beispiel im Terminal:",
          { code: "git rebase --abort\ngit merge --abort" },
        ],
      },
      en: {
        title: "Resolve conflicts",
        keywords: "merge conflict rebase conflict resolve commits blocked conflicts with the remote ai resolves conflict rebase or merge is not finished yet",
        body: [
          "If your state and the server's cannot be combined automatically during a pull or push, FORGE aborts the attempt. It then starts a new session in which the AI merges the states. It asks when something is unclear.",
          "Files with an open conflict have a `!` under **Changes**. Commits are blocked as long as there are any. Resolve them yourself in your editor or ask the AI.",
          "If FORGE says that a rebase or merge is not finished yet, you started it elsewhere. Finish or abort it, for example in the terminal:",
          { code: "git rebase --abort\ngit merge --abort" },
        ],
      },
    },
    {
      id: "restore",
      de: {
        title: "Früheren Stand wiederherstellen",
        keywords: "zurück zu commit rückgängig machen alte version wiederherstellen änderungen verwerfen beiseitelegen stash zurückholen git stash pop undo revert reset",
        body: [
          {
            steps: [
              "Klicke im **Verlauf** mit der rechten Maustaste auf den Commit und wähle **Wiederherstellen**.",
              "Bestätige **Auf diesen Stand zurück?**.",
              "Prüfe das Ergebnis unter **Änderungen** und committe es.",
            ],
          },
          "Alle Dateien des Projekts bekommen den Stand dieses Commits, als neue, nicht committete Änderungen. Branch und Verlauf bleiben, wie sie sind.",
          "Beim obersten Commit heißt der Eintrag **Beiseitelegen**. Er nimmt nur deine offenen Änderungen weg.",
          "Nicht committete Dateien sichert FORGE vorher im Git-Stash. So holst du sie zurück:",
          { code: "git stash pop" },
          "Willst du nur einen Durchlauf der KI zurücknehmen, geht das direkt im Chat. Siehe [Sessions](sessions).",
        ],
      },
      en: {
        title: "Restore an earlier state",
        keywords: "back to commit undo old version restore discard changes put aside get stash back git stash pop revert reset",
        body: [
          {
            steps: [
              "Right-click the commit in the **History** and choose **Restore**.",
              "Confirm **Go back to this state?**.",
              "Check the result under **Changes** and commit it.",
            ],
          },
          "All files of the project get the state of this commit, as new, uncommitted changes. Branch and history stay as they are.",
          "For the topmost commit the entry is called **Put aside**. It only takes away your open changes.",
          "FORGE first saves uncommitted files in the Git stash. This brings them back:",
          { code: "git stash pop" },
          "If you only want to undo one run of the AI, you can do that right in the chat. See [Sessions](sessions).",
        ],
      },
    },
  ],
});
