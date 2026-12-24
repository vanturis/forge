import { definePage } from "../types";

export default definePage({
  de: {
    title: "Automatik und Tags",
    lead: "Was FORGE in einem Projekt selbst erledigt: planen, testen, committen, pushen, Agenten zusammenführen. Alles einzeln schaltbar.",
    keywords: "automatik automatisch tags automatisierung projekt",
  },
  en: {
    title: "Automation and tags",
    lead: "What FORGE does by itself in a project: plan, test, commit, push, merge agents. Each can be switched separately.",
    keywords: "automation automatic tags project",
  },
  sections: [
    {
      id: "switches",
      de: {
        title: "Alle Schalter im Überblick",
        keywords: "automatik einschalten ausschalten tags liste plan-first auto-test auto-commit auto-push auto-merge review-required no-network project-files-only no-prompts sandbox-only standard",
        body: [
          "Die Schalter stehen unter **Projekt-Einstellungen > Automatik** und gelten je Projekt. FORGE speichert sie als Tags. Bei neuen Projekten mit Git ist nur **Agenten automatisch zusammenführen** an.",
          {
            head: ["Schalter", "Tag", "Wirkung"],
            rows: [
              ["**Erst planen**", "`plan-first`", "Neue Sessions starten im Plan-Modus."],
              ["**Automatisch testen**", "`auto-test`", "Führt nach einem Durchlauf den Testbefehl aus."],
              ["**Automatisch committen**", "`auto-commit`", "Committet nach einem Durchlauf die dabei geänderten Dateien."],
              ["**Automatisch pushen**", "`auto-push`", "Pusht nach einem automatischen Commit, nie auf `main` oder `master`."],
              ["**Agenten automatisch zusammenführen**", "`auto-merge`", "Übernimmt die Arbeit fertiger Agenten."],
              ["**Commits nur nach Prüfung**", "`review-required`", "Verhindert automatische Commits."],
              ["**Ohne Internet**", "`no-network`", "Die KI bekommt keine Web-Tools."],
              ["**Dateien nur im Projekt**", "`project-files-only`", "Datei-Werkzeuge arbeiten nur im Projektordner."],
              ["**Ohne Rückfragen**", "`no-prompts`", "Was eine Freigabe bräuchte, wird abgelehnt."],
              ["**Autonomous sperren**", "`sandbox-only`", "Das Profil Autonomous ist gesperrt."],
            ],
          },
          "In Projekten [ohne Git](projects) fehlen die vier Schalter für Commit, Push, Zusammenführen und Prüfung.",
        ],
      },
      en: {
        title: "All switches at a glance",
        keywords: "automation turn on off tags list plan-first auto-test auto-commit auto-push auto-merge review-required no-network project-files-only no-prompts sandbox-only default",
        body: [
          "The switches are under **Project settings > Automation** and apply per project. FORGE stores them as tags. For new projects with Git only **Merge agents automatically** is on.",
          {
            head: ["Switch", "Tag", "Effect"],
            rows: [
              ["**Plan first**", "`plan-first`", "New sessions start in plan mode."],
              ["**Test automatically**", "`auto-test`", "Runs the test command after a run."],
              ["**Commit automatically**", "`auto-commit`", "After a run, commits the files changed in it."],
              ["**Push automatically**", "`auto-push`", "Pushes after an automatic commit, never to `main` or `master`."],
              ["**Merge agents automatically**", "`auto-merge`", "Takes over the work of finished agents."],
              ["**Commits only after review**", "`review-required`", "Prevents automatic commits."],
              ["**No internet**", "`no-network`", "The AI gets no web tools."],
              ["**Files only in the project**", "`project-files-only`", "File tools work only in the project folder."],
              ["**No questions**", "`no-prompts`", "What would need an approval is denied."],
              ["**Lock Autonomous**", "`sandbox-only`", "The Autonomous profile is locked."],
            ],
          },
          "Projects [without Git](projects) do not have the four switches for commit, push, merge and review.",
        ],
      },
    },
    {
      id: "test",
      de: {
        title: "Automatisch testen",
        keywords: "tests automatisch ausführen testbefehl einrichten auto-test tests laufen nicht übersprungen tests fehlgeschlagen",
        body: [
          {
            steps: [
              "Trag unter **Projekt-Einstellungen > Allgemein** den **Testbefehl** ein, zum Beispiel `pnpm test`.",
              "Schalte unter **Automatik** **Automatisch testen** ein.",
            ],
          },
          "FORGE testet nach einem erfolgreichen Durchlauf. Der Lauf entfällt, wenn sich nur Texte, Bilder oder Projektwissen geändert haben oder die KI die Tests nach ihrer letzten Änderung schon erfolgreich ausgeführt hat. Der Grund steht im Chat.",
          "Schlagen die Tests fehl, bekommt die KI das Ergebnis mit deiner nächsten Nachricht. FORGE committet dann nicht.",
          "Der Testbefehl bekommt die Variablen aus der [Test-.env](dev-tools) und die Adresse der Test-Datenbank, wenn sie läuft.",
        ],
      },
      en: {
        title: "Test automatically",
        keywords: "run tests automatically set up test command auto-test tests do not run skipped tests failed",
        body: [
          {
            steps: [
              "Enter the **Test command** under **Project settings > General**, for example `pnpm test`.",
              "Switch on **Test automatically** under **Automation**.",
            ],
          },
          "FORGE tests after a successful run. It skips the tests if only texts, images or project knowledge changed, or if the AI already ran them successfully after its last change. The chat shows the reason.",
          "If the tests fail, the AI gets the result with your next message. FORGE does not commit in that case.",
          "The test command gets the variables of the [test .env](dev-tools) and the address of the test database while it runs.",
        ],
      },
    },
    {
      id: "commit-push",
      de: {
        title: "Automatisch committen und pushen",
        keywords: "auto commit auto push einschalten forge committet selbst übersprungen auf main pushen nicht gepusht geschützt review-required prüfung verlangt",
        body: [
          "Mit **Automatisch committen** committet FORGE nach jedem erfolgreichen Durchlauf mit einer Nachricht von der KI. Ist **Automatisch testen** an, müssen die Tests vorher grün sein.",
          {
            list: [
              "In den Commit kommen nur Dateien, die sich während des Durchlaufs geändert haben. Was vorher schon offen war, bleibt offen.",
              "Zugangsdaten, erzeugte Dateien und Dateien mit Konflikten lässt FORGE weg.",
              "Ändern sich Dateien nach dem Durchlauf weiter, überspringt FORGE den Commit und sagt es im Chat.",
            ],
          },
          "**Automatisch pushen** pusht direkt nach einem solchen Commit. Auf `main` und `master` pusht FORGE nie von selbst und nie mit Force. Dort klickst du im Bereich [Git](git) auf **Push**.",
          "**Commits nur nach Prüfung** hat Vorrang: Ist es an, committest du selbst im Bereich **Git**.",
        ],
      },
      en: {
        title: "Commit and push automatically",
        keywords: "auto commit auto push turn on forge commits itself skipped push to main not pushed protected review-required review",
        body: [
          "With **Commit automatically** FORGE commits after every successful run, with a message by the AI. If **Test automatically** is on, the tests have to pass first.",
          {
            list: [
              "The commit contains only files that changed during the run. What was open before stays open.",
              "FORGE leaves out credentials, generated files and files with conflicts.",
              "If files keep changing after the run, FORGE skips the commit and says so in the chat.",
            ],
          },
          "**Push automatically** pushes right after such a commit. FORGE never pushes to `main` or `master` by itself and never with force. There you click **Push** in the [Git](git) area.",
          "**Commits only after review** takes precedence: if it is on, you commit yourself in the **Git** area.",
        ],
      },
    },
    {
      id: "merge-agents",
      de: {
        title: "Agenten automatisch zusammenführen",
        keywords: "auto merge agent fertig branch übernehmen worktree löschen konflikt agent wartet nicht zusammengeführt ausschalten",
        body: [
          "Endet der Durchlauf eines [Agenten](agents) ohne Fehler, übernimmt FORGE seinen Branch in den Branch, von dem er gestartet ist. Worktree und Branch werden danach gelöscht. Mit **Automatisch testen** müssen die Tests grün sein.",
          {
            list: [
              "Bei Konflikten löst der Agent sie selbst, höchstens drei Mal.",
              "Kann das Projekt die Arbeit gerade nicht aufnehmen oder laufen beim Agenten noch Hintergrundaufgaben, wartet FORGE und versucht es wieder.",
              "Was nicht klappt, legt FORGE dir zur Entscheidung vor.",
            ],
          },
          "Der Schalter ist bei neuen Projekten mit Git an. Schaltest du ihn aus, entscheidest du bei jedem fertigen Agenten selbst.",
        ],
      },
      en: {
        title: "Merge agents automatically",
        keywords: "auto merge agent finished take over branch delete worktree conflict agent waiting not merged turn off",
        body: [
          "When the run of an [agent](agents) ends without errors, FORGE merges its branch into the branch it started from. Worktree and branch are deleted afterwards. With **Test automatically** the tests have to pass.",
          {
            list: [
              "On conflicts the agent resolves them itself, three times at most.",
              "If the project cannot take the work right now, or the agent still has background tasks, FORGE waits and tries again.",
              "Whatever fails, FORGE puts to you for a decision.",
            ],
          },
          "The switch is on for new projects with Git. If you turn it off, you decide yourself for every finished agent.",
        ],
      },
    },
    {
      id: "limits",
      de: {
        title: "Einschränkungen für die KI",
        keywords: "ohne internet web suche verbieten dateien außerhalb projekt sperren ohne rückfragen unbeaufsichtigt nachts autonomous sperren codex startet nicht tag gesperrt",
        body: [
          {
            head: ["Schalter", "Was du wissen musst"],
            rows: [
              ["**Ohne Internet**", "Nimmt `WebFetch` und `WebSearch` weg. Terminal-Befehle können weiter ins Netz."],
              ["**Dateien nur im Projekt**", "Gilt für Lesen und Schreiben mit den Datei-Werkzeugen, nicht für Terminal-Befehle. Wirkt ab dem nächsten Start einer Session."],
              ["**Ohne Rückfragen**", "Für Sessions, bei denen niemand zusieht. Die KI stellt keine Fragen und arbeitet weiter, wenn etwas abgelehnt wird. Gilt nicht im Plan-Modus und erst ab dem nächsten Start einer Session."],
              ["**Autonomous sperren**", "Steht das Projekt auf Autonomous, wechselt es auf Balanced."],
            ],
          },
          { note: "**Ohne Internet** und **Dateien nur im Projekt** kann FORGE bei Codex und Antigravity nicht durchsetzen. In solchen Projekten führt deshalb nur Claude Code Sessions." },
          "Was in jedem Projekt gesperrt ist, steht in der [Sperrliste](blocklist).",
        ],
      },
      en: {
        title: "Limits for the AI",
        keywords: "no internet forbid web search block files outside project no questions unattended overnight lock autonomous codex does not start tag blocked",
        body: [
          {
            head: ["Switch", "What to know"],
            rows: [
              ["**No internet**", "Takes away `WebFetch` and `WebSearch`. Terminal commands can still reach the network."],
              ["**Files only in the project**", "Covers reading and writing with the file tools, not terminal commands. Takes effect the next time a session starts."],
              ["**No questions**", "For sessions nobody watches. The AI asks no questions and carries on when something is denied. Does not apply in plan mode and takes effect the next time a session starts."],
              ["**Lock Autonomous**", "If the project is set to Autonomous, it switches to Balanced."],
            ],
          },
          { note: "FORGE cannot enforce **No internet** and **Files only in the project** with Codex and Antigravity. In such projects only Claude Code leads sessions." },
          "What is blocked in every project is in the [blocklist](blocklist).",
        ],
      },
    },
    {
      id: "own-tags",
      de: {
        title: "Eigene Tags",
        keywords: "tag anlegen eigene tags kunde status label ungültiger tag projekte markieren",
        body: [
          "Unter **Eigene Tags** legst du beliebige Tags an, zum Beispiel für Kunde oder Status. Sie haben keine Wirkung, aber die Suche unter **Projekte** findet sie. Erlaubt sind Kleinbuchstaben, Ziffern und Bindestriche.",
        ],
      },
      en: {
        title: "Custom tags",
        keywords: "create tag own tags client status label invalid tag mark projects",
        body: [
          "Under **Custom tags** you add any tags you like, for example for client or status. They have no effect, but the search under **Projects** finds them. Lowercase letters, digits and hyphens are allowed.",
        ],
      },
    },
    {
      id: "push-on-close",
      de: {
        title: "Beim Schließen pushen",
        keywords: "vor dem schließen alles pushen frage beim beenden nervt nicht mehr fragen anderes gerät weiterarbeiten ungepusht laptop",
        body: [
          "Schließt du FORGE, während Projekte noch Änderungen oder Commits haben, die nicht auf GitHub sind, fragt es **Vor dem Schließen alles pushen?**.",
          {
            list: [
              "**Pushen und schließen** committet die offenen Änderungen dieser Projekte und pusht sie, auch auf `main`.",
              "**Ohne Pushen schließen** lässt alles, wie es ist.",
              "**Nicht mehr fragen** schaltet die Frage ab.",
            ],
          },
          "Gefragt wird nur für Projekte mit einem Remote. Dateien mit Zugangsdaten und erzeugte Dateien bleiben außen vor. Wieder einschalten: **Einstellungen > Allgemein > Beim Schließen nach Ungepushtem fragen**.",
        ],
      },
      en: {
        title: "Push when closing",
        keywords: "push everything before closing question on quit don't ask again continue on another device unpushed laptop",
        body: [
          "If you close FORGE while projects still have changes or commits that are not on GitHub, it asks **Push everything before closing?**.",
          {
            list: [
              "**Push and close** commits the open changes of these projects and pushes them, also to `main`.",
              "**Close without pushing** leaves everything as it is.",
              "**Don't ask again** turns the question off.",
            ],
          },
          "FORGE only asks for projects with a remote. Files with credentials and generated files are left out. To turn it back on: **Settings > General > Ask about unpushed work when closing**.",
        ],
      },
    },
  ],
});
