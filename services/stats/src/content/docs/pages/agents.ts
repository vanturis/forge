import { definePage } from "../types";

export default definePage({
  de: {
    title: "Parallele Agenten",
    lead: "Mehrere Aufgaben gleichzeitig: Jeder Agent arbeitet in einer eigenen Kopie des Projekts auf einem eigenen Branch.",
    keywords: "agent worktree gleichzeitig parallel mehrere aufgaben branch",
  },
  en: {
    title: "Parallel agents",
    lead: "Several tasks at the same time: every agent works in its own copy of the project on its own branch.",
    keywords: "agent worktree simultaneously parallel several tasks branch",
  },
  sections: [
    {
      id: "overview",
      de: {
        title: "Was ein Agent ist",
        keywords: "unterschied subagent agent worktree was macht ein agent wozu eigener ordner voraussetzung git",
        body: [
          "Ein Agent ist eine eigene Session in einem Git-Worktree: einem eigenen Ordner mit eigenem Branch. Seine Änderungen berühren deinen Ordner erst, wenn seine Arbeit zusammengeführt wird.",
          "Agenten lohnen sich für Aufgaben, die nichts voneinander brauchen. Das Projekt braucht dafür ein [Git](git)-Repository mit mindestens einem Commit.",
          {
            head: ["", "Paralleler Agent", "Subagent"],
            rows: [
              ["Wo er arbeitet", "Eigener Ordner, eigener Branch", "Im Ordner der Session"],
              ["Wer ihn startet", "Du oder die KI", "Das Programm des Anbieters innerhalb einer Session"],
              ["Wo du ihn siehst", "Bereich **Agenten** und Navigation, mit eigenem Chat", "Im Chat der Session"],
            ],
          },
        ],
      },
      en: {
        title: "What an agent is",
        keywords: "difference subagent agent worktree what does an agent do why own folder requirement git",
        body: [
          "An agent is a session of its own in a Git worktree: a folder of its own with its own branch. Its changes only touch your folder once its work is merged.",
          "Agents pay off for tasks that need nothing from each other. The project needs a [Git](git) repository with at least one commit.",
          {
            head: ["", "Parallel agent", "Subagent"],
            rows: [
              ["Where it works", "Own folder, own branch", "In the folder of the session"],
              ["Who starts it", "You or the AI", "The provider's program within a session"],
              ["Where you see it", "Tab **Agents** and navigation, with its own chat", "In the chat of the session"],
            ],
          },
        ],
      },
    },
    {
      id: "start",
      de: {
        title: "Agenten starten",
        keywords: "neuer agent anlegen starten mehrere agenten gleichzeitig ki soll agenten starten start_agent anderes modell codex als agent",
        body: [
          "**Über die KI:** Schreib in einer Session zum Beispiel „Mach beides parallel mit Agenten“. Die KI teilt die Arbeit auf und startet sie. Je nach [Rechteprofil](permissions) fragt sie vorher. Du kannst auch sagen, welcher Anbieter und welches Modell den Agenten führen soll.",
          "**Selbst:**",
          {
            steps: [
              "Öffne im Projekt den Bereich **Agenten** und klick auf **Paralleler Agent**.",
              "Gib dem Branch einen Namen, zum Beispiel `agent/csv-export`.",
              "Beschreib unter **Erste Aufgabe (optional)**, was er tun soll. Er kennt deinen Chat nicht, der Auftrag muss also für sich allein verständlich sein.",
              "Klick auf **Starten**.",
            ],
          },
          "Ist ein Agent fertig, den die KI gestartet hat, bekommt ihre Session sein Ergebnis und macht damit weiter. Agenten können keine weiteren Agenten starten.",
        ],
      },
      en: {
        title: "Start agents",
        keywords: "new agent create start several agents at once let the ai start agents start_agent other model codex as agent",
        body: [
          "**Through the AI:** Write in a session, for example, “Do both in parallel with agents”. The AI splits the work and starts them. Depending on the [permission profile](permissions) it asks first. You can also say which provider and which model should lead the agent.",
          "**Yourself:**",
          {
            steps: [
              "Open the tab **Agents** in the project and click **Parallel agent**.",
              "Give the branch a name, for example `agent/csv-export`.",
              "Describe under **First task (optional)** what it should do. It does not know your chat, so the task has to make sense on its own.",
              "Click **Start**.",
            ],
          },
          "When an agent the AI started is done, the AI's session gets its result and goes on with it. Agents cannot start further agents.",
        ],
      },
    },
    {
      id: "uncommitted",
      de: {
        title: "Nicht committete Änderungen mitgeben",
        keywords: "agent sieht meine änderungen nicht uncommitted changes dateien fehlen im agenten alter stand with_changes",
        body: [
          "Ein Agent beginnt beim letzten Commit. Was du noch nicht committet hast, sieht er nicht.",
          "Startet ihn die KI, kannst du ihr sagen, dass er den aktuellen Stand mitbekommen soll. Sein Branch beginnt dann mit einem Commit dieses Stands, ohne `.env`, Schlüssel und Build-Ausgaben. Dein Ordner bleibt unverändert.",
          "Startest du ihn selbst im Bereich **Agenten**, committe vorher.",
        ],
      },
      en: {
        title: "Pass on uncommitted changes",
        keywords: "agent does not see my changes uncommitted changes files missing in agent old state with_changes",
        body: [
          "An agent begins at the last commit. It does not see what you have not committed yet.",
          "If the AI starts it, you can tell it that the agent should get the current state. Its branch then begins with a commit of that state, without `.env`, keys and build output. Your folder stays unchanged.",
          "If you start it yourself in the tab **Agents**, commit first.",
        ],
      },
    },
    {
      id: "environment",
      de: {
        title: "Was FORGE im Ordner vorbereitet",
        keywords: "node_modules abhängigkeiten installieren env datei dev-server port datenbank worktree einrichten vorbereitung fehlgeschlagen",
        body: [
          "FORGE richtet den Ordner des Agenten wie deinen ein, während er schon arbeitet:",
          {
            list: [
              "Lokale Konfiguration, die Git ignoriert, etwa `.env`",
              "Abhängigkeiten, zum Beispiel mit pnpm, npm, yarn, bun oder uv",
              "Vorhandene Build-Ausgaben",
              "Eine eigene Test-Datenbank",
              "Einen eigenen [Dev-Server](dev-tools) auf eigenem Port. Er startet von selbst, wenn der des Hauptprojekts läuft.",
            ],
          },
          "Schlägt ein Schritt fehl, zeigt ihn die Karte im Bereich **Agenten**. Per Rechtsklick geht **Vorbereitung wiederholen**.",
        ],
      },
      en: {
        title: "What FORGE prepares in the folder",
        keywords: "node_modules install dependencies env file dev server port database set up worktree preparation failed",
        body: [
          "FORGE sets up the agent's folder like yours while the agent already works:",
          {
            list: [
              "Local configuration that Git ignores, such as `.env`",
              "Dependencies, for example with pnpm, npm, yarn, bun or uv",
              "Existing build output",
              "A test database of its own",
              "A [dev server](dev-tools) of its own on its own port. It starts by itself when the one of the main project is running.",
            ],
          },
          "If a step fails, the card in the tab **Agents** shows it. A right click offers **Retry preparation**.",
        ],
      },
    },
    {
      id: "finish",
      de: {
        title: "Zusammenführen oder verwerfen",
        keywords: "merge mergen agent abschließen übernehmen verwerfen löschen branch zurückführen agent fertig discard",
        body: [
          "Ist ein Agent fertig, zeigt FORGE **Agent fertig** mit Zusammenfassung, Commits und geänderten Dateien. Später erreichst du das über **Abschließen** im Bereich **Agenten**.",
          {
            head: ["Wahl", "Was passiert"],
            rows: [
              ["**Zusammenführen**", "Offene Änderungen werden committet, dann geht die Arbeit in den Branch, von dem der Agent abgezweigt ist. Danach sind Worktree und Branch gelöscht."],
              ["**Verwerfen**", "Worktree und Branch werden gelöscht. Die Arbeit lässt sich nicht wiederherstellen."],
              ["**Später**", "Alles bleibt, wie es ist."],
            ],
          },
          "**Entfernen** löscht nur den Ordner. Der Branch bleibt, außer du wählst **Branch auch löschen (ohne Merge)**.",
        ],
      },
      en: {
        title: "Merge or discard",
        keywords: "merge finish agent take over discard delete branch bring back agent done",
        body: [
          "When an agent is done, FORGE shows **Agent done** with summary, commits and changed files. Later you get there with **Finish** in the tab **Agents**.",
          {
            head: ["Choice", "What happens"],
            rows: [
              ["**Merge**", "Open changes are committed, then the work goes into the branch the agent started from. After that, worktree and branch are deleted."],
              ["**Discard**", "Worktree and branch are deleted. The work cannot be restored."],
              ["**Later**", "Everything stays as it is."],
            ],
          },
          "**Remove** only deletes the folder. The branch stays unless you choose **Also delete the branch (without merge)**.",
        ],
      },
    },
    {
      id: "auto-merge",
      de: {
        title: "Automatisch zusammenführen und Konflikte",
        keywords: "auto-merge automatik merge konflikt konflikte beim zusammenführen noch nicht zusammengeführt wartet agent wird nicht gemergt",
        body: [
          "Mit **Agenten automatisch zusammenführen** übernimmt FORGE die Arbeit, sobald der Durchlauf eines Agenten ohne Fehler endet. Bei neuen Projekten mit Git ist das an. Du änderst es in den Projekt-Einstellungen unter **Automatik**, siehe [Automatik](automation).",
          {
            list: [
              "**Tests:** Ist **Automatisch testen** an, müssen sie grün sein.",
              "**Neue Commits im Ziel-Branch:** FORGE setzt die Arbeit des Agenten obendrauf.",
              "**Konflikte:** Der Agent bekommt den Auftrag, sie selbst zu lösen. Klappt das nicht, entscheidest du.",
              "**Noch nicht zusammengeführt:** Im Projekt liegen offene Änderungen im Weg, oder dort arbeitet eine Session. Committe sie oder warte. Mit eingeschalteter Automatik versucht FORGE es von selbst wieder.",
            ],
          },
        ],
      },
      en: {
        title: "Automatic merging and conflicts",
        keywords: "auto-merge automation merge conflict merge conflicts not merged yet waiting agent is not merged",
        body: [
          "With **Merge agents automatically**, FORGE takes over the work as soon as an agent's run ends without errors. It is on for new projects with Git. You change it in the project settings under **Automation**, see [Automation](automation).",
          {
            list: [
              "**Tests:** If **Test automatically** is on, they have to pass.",
              "**New commits in the target branch:** FORGE puts the agent's work on top.",
              "**Conflicts:** The agent gets the task of resolving them itself. If that fails, you decide.",
              "**Not merged yet:** Open changes in the project are in the way, or a session is working there. Commit them or wait. With the automation on, FORGE tries again by itself.",
            ],
          },
        ],
      },
    },
    {
      id: "disable",
      de: {
        title: "Agenten für ein Projekt ausschalten",
        keywords: "keine agenten verbieten deaktivieren ki soll keine agenten starten limit sparen nacheinander",
        body: [
          "Schalte in den Projekt-Einstellungen unter **Allgemein** den Punkt **Keine parallelen Agenten** ein. Die KI arbeitet dann alles nacheinander ab. Bestehende Agenten laufen bis zum Abschluss weiter.",
          "Jeder Agent verbraucht dein Abo wie eine eigene Session. Mehrere gleichzeitig füllen das [Limit](usage) entsprechend schneller.",
        ],
      },
      en: {
        title: "Switch off agents for a project",
        keywords: "no agents forbid disable ai should not start agents save limit one after another",
        body: [
          "In the project settings under **General**, switch on **No parallel agents**. The AI then does everything one after another. Existing agents keep running until you finish them.",
          "Every agent uses your plan like a session of its own. Several at once fill the [limit](usage) accordingly faster.",
        ],
      },
    },
  ],
});
