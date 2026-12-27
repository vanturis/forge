import { definePage } from "../types";

export default definePage({
  de: {
    title: "Abgleich mit anderen PCs",
    lead: "Dieselben Projekte und Einstellungen auf mehreren PCs, verschlüsselt über ein privates Repository in deinem GitHub-Konto.",
    keywords: "sync synchronisierung abgleich mehrere computer zweiter pc laptop cloud github forge-data",
  },
  en: {
    title: "Sync",
    lead: "The same projects and settings on several PCs, encrypted through a private repository in your GitHub account.",
    keywords: "synchronize several computers second pc laptop cloud github forge-data synchronisierung",
  },
  sections: [
    {
      id: "contents",
      de: {
        title: "Was abgeglichen wird",
        keywords: "inhalt chatverläufe synchronisieren sessions projekte dateien verschlüsselt sicher was wird synchronisiert",
        body: [
          {
            head: ["Dabei", "Nicht dabei"],
            rows: [
              ["Einstellungen von FORGE", "Chatverläufe"],
              ["Projekte mit Einstellungen und Dev-Tools", "Dateien der Projekte"],
              ["Git-Name und E-Mail", "Pfade dieses PCs und der Update-Kanal"],
              ["Regeln, Hooks, Agents, Commands, Skills und MCP-Server von Claude Code, Codex und Antigravity", "Anmeldungen und welche Anbieter eingeschaltet sind"],
            ],
          },
          "Bis auf den Namen des PCs ist alles mit deinem Sync-Passwort verschlüsselt (AES-256). GitHub sieht nur unlesbare Daten. FORGE schreibt nur in ein privates Repository.",
          "Den Code deiner Projekte bringst du wie gewohnt mit [Git](git) auf andere Rechner.",
        ],
      },
      en: {
        title: "What is synced",
        keywords: "contents chat history sync sessions projects files encrypted secure",
        body: [
          {
            head: ["Included", "Not included"],
            rows: [
              ["FORGE settings", "Chat histories"],
              ["Projects with settings and dev tools", "The files of the projects"],
              ["Git name and email", "Paths on this PC and the update channel"],
              ["Rules, hooks, agents, commands, skills and MCP servers of Claude Code, Codex and Antigravity", "Sign-ins and which providers are switched on"],
            ],
          },
          "Except for the PC's name, everything is encrypted with your sync password (AES-256). GitHub only sees unreadable data. FORGE only writes to a private repository.",
          "Bring the code of your projects to other computers with [Git](git) as usual.",
        ],
      },
    },
    {
      id: "setup",
      de: {
        title: "Abgleich einrichten",
        keywords: "synchronisierung einschalten aktivieren sync-passwort festlegen erster pc github anmelden mindestens 12 zeichen",
        body: [
          {
            steps: [
              "Öffne **Einstellungen > GitHub** und melde dich unter **Konto** bei [GitHub](github) an.",
              "Öffne **Einstellungen > Sicherung und Sync** und schalte **Abgleich über GitHub** ein.",
              "Lege ein **Sync-Passwort** mit mindestens 12 Zeichen fest und klicke auf **Festlegen**.",
            ],
          },
          "FORGE legt in deinem Konto das private Repository `forge-data` an. Änderungen gehen nach etwa 10 Sekunden dorthin. Neues von anderen PCs holt FORGE alle 10 Minuten oder sofort mit **Jetzt abgleichen**.",
          { warn: "FORGE kann das Sync-Passwort nicht wiederherstellen. Du brauchst es auf jedem weiteren PC. Speichere es in deinem Passwort-Manager." },
        ],
      },
      en: {
        title: "Set up sync",
        keywords: "turn on enable set sync password first pc sign in github at least 12 characters",
        body: [
          {
            steps: [
              "Open **Settings > GitHub** and sign in to [GitHub](github) under **Account**.",
              "Open **Settings > Backup and sync** and switch on **Sync through GitHub**.",
              "Choose a **Sync password** with at least 12 characters and click **Set**.",
            ],
          },
          "FORGE creates the private repository `forge-data` in your account. Changes go there after about 10 seconds. FORGE fetches news from other PCs every 10 minutes, or right away with **Sync now**.",
          { warn: "FORGE cannot recover the sync password. You need it on every further PC. Save it in your password manager." },
        ],
      },
    },
    {
      id: "second-computer",
      de: {
        title: "Einen weiteren PC verbinden",
        keywords: "zweiter computer entsperren projekte holen klonen projekte von anderen pcs neuer rechner",
        body: [
          {
            steps: [
              "Installiere FORGE und melde dich mit demselben GitHub-Konto an, im Einrichtungsassistenten oder unter **Einstellungen > GitHub**.",
              "Schalte unter **Einstellungen > Sicherung und Sync** den Abgleich ein, gib das Sync-Passwort vom ersten PC ein und klicke auf **Entsperren**.",
              "Lege unter **Einstellungen > Allgemein** den **Ordner für neue Projekte** fest.",
              "Klicke unter **Projekte von anderen PCs** bei jedem gewünschten Projekt auf **Holen**. FORGE klont es.",
            ],
          },
          { note: "Ein Projekt ohne Git-Remote lässt sich nicht holen. Veröffentliche es zuerst auf dem anderen PC." },
          "Beim ersten Abgleich gelten die Werte von GitHub. Was es nur auf dem neuen PC gibt, kommt dazu.",
        ],
      },
      en: {
        title: "Connect another PC",
        keywords: "second computer unlock fetch projects clone projects from other pcs new computer",
        body: [
          {
            steps: [
              "Install FORGE and sign in with the same GitHub account, in the setup assistant or under **Settings > GitHub**.",
              "Switch on sync under **Settings > Backup and sync**, enter the sync password from the first PC and click **Unlock**.",
              "Set the **Folder for new projects** under **Settings > General**.",
              "Under **Projects from other PCs**, click **Fetch** for each project you want. FORGE clones it.",
            ],
          },
          { note: "A project without a Git remote cannot be fetched. Publish it on the other PC first." },
          "On the first sync, the values from GitHub apply. Whatever exists only on the new PC is added.",
        ],
      },
    },
    {
      id: "conflicts",
      de: {
        title: "Konflikte und „Nur auf diesem PC“",
        keywords: "nur lokal gelöscht anderer pc wieder abgleichen badge out of sync gleichzeitig geändert welcher stand gewinnt",
        body: [
          "FORGE vergleicht jede Einstellung, jedes Projekt und jede Datei einzeln. Hast du dasselbe auf zwei PCs geändert, gilt der Stand, der zuerst auf GitHub war.",
          "Entfernst du auf einem PC etwas, löscht FORGE es auf den anderen nicht. Dort steht es unter **Nur auf diesem PC**, und du entscheidest:",
          {
            head: ["Knopf", "Wirkung"],
            rows: [
              ["**Wieder abgleichen**", "Es bleibt und geht wieder auf alle PCs."],
              ["**Auf GitHub-Stand setzen**", "Es wird auch hier entfernt. Vorher legt FORGE ein Backup an. Bei Projekten bleibt der Ordner, die Session-Historie in FORGE ist weg."],
            ],
          },
        ],
      },
      en: {
        title: "Conflicts and “Only on this PC”",
        keywords: "local only deleted other pc sync again badge out of sync changed at the same time which state wins",
        body: [
          "FORGE compares every setting, project and file one by one. If you changed the same thing on two PCs, the state that reached GitHub first applies.",
          "If you remove something on one PC, FORGE does not delete it on the others. There it is listed under **Only on this PC**, and you decide:",
          {
            head: ["Button", "Effect"],
            rows: [
              ["**Sync again**", "It stays and goes to all PCs again."],
              ["**Match GitHub**", "It is removed here too. FORGE creates a backup first. For projects the folder stays, the session history in FORGE is gone."],
            ],
          },
        ],
      },
    },
    {
      id: "versions",
      de: {
        title: "Früheren Stand zurückholen",
        keywords: "versionen auf github verlauf rückgängig alte einstellungen wiederherstellen commit history",
        body: [
          "Jeder Abgleich ist ein Commit in `forge-data`. So holst du einen früheren Stand zurück:",
          {
            steps: [
              "Öffne **Einstellungen > Sicherung und Sync** und gehe zu **Zu einem früheren Stand zurück**. Die Stände von GitHub tragen das Schild **GitHub**.",
              "Klicke beim gewünschten Stand auf **Zurückholen**.",
              "Wähle, welche Teile zurückkommen.",
            ],
          },
          "Vorher sichert FORGE den aktuellen Stand lokal. Deine anderen PCs bekommen den zurückgeholten Stand mit dem nächsten Abgleich. Ein Stand mit einem früheren Sync-Passwort lässt sich nicht öffnen.",
        ],
      },
      en: {
        title: "Restore an earlier state",
        keywords: "versions on github history undo old settings restore commit",
        body: [
          "Every sync is a commit in `forge-data`. To restore an earlier state:",
          {
            steps: [
              "Open **Settings > Backup and sync** and go to **Go back to an earlier state**. The states on GitHub carry the label **GitHub**.",
              "Click **Restore** next to the state you want.",
              "Choose which parts come back.",
            ],
          },
          "FORGE first backs up the current state locally. Your other PCs get the restored state with the next sync. A state with an earlier sync password cannot be opened.",
        ],
      },
    },
    {
      id: "hard-sync",
      de: {
        title: "Wenn etwas auseinanderläuft",
        keywords: "hart abgleichen neu anfangen passwort vergessen sync-passwort zurücksetzen überschreiben reset neuanfang repository löschen ausschalten deaktivieren",
        body: [
          {
            head: ["Unter „Wenn etwas auseinanderläuft“", "Wirkung"],
            rows: [
              ["**Diesen PC auf den Stand von GitHub setzen**", "Alle Werte kommen von GitHub. Was dort fehlt, wird hier entfernt. Projektordner bleiben. Vorher legt FORGE ein Backup an."],
              ["**GitHub mit diesem PC überschreiben**", "Der Stand dieses PCs geht mit einem neuen Sync-Passwort nach GitHub. Die anderen PCs brauchen danach das neue Passwort."],
            ],
          },
          "Hast du das Sync-Passwort vergessen, nimm auf dem PC mit dem besten Stand **GitHub mit diesem PC überschreiben**. Fragt FORGE gerade nach dem Passwort, führt **Passwort vergessen** zum selben Schritt.",
          "Schaltest du den Abgleich aus, bleibt `forge-data` auf GitHub stehen. Lösche das Repository dort selbst, wenn du es nicht mehr brauchst.",
        ],
      },
      en: {
        title: "When something drifts apart",
        keywords: "hard sync start over forgot password reset sync password overwrite fresh start delete repository turn off disable",
        body: [
          {
            head: ["Under “When something drifts apart”", "Effect"],
            rows: [
              ["**Set this PC to the state on GitHub**", "All values come from GitHub. Whatever is missing there is removed here. Project folders stay. FORGE creates a backup first."],
              ["**Overwrite GitHub with this PC**", "This PC's state goes to GitHub with a new sync password. The other PCs then need the new password."],
            ],
          },
          "If you forgot the sync password, use **Overwrite GitHub with this PC** on the PC with the best state. If FORGE is asking for the password right now, **Forgot password** leads to the same step.",
          "If you turn sync off, `forge-data` stays on GitHub. Delete the repository there yourself if you no longer need it.",
        ],
      },
    },
  ],
});
