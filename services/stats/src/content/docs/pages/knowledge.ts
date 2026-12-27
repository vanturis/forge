import { definePage } from "../types";

export default definePage({
  de: {
    title: "Projektwissen",
    lead: "Entscheidungen und Stolperfallen des Projekts, die jede neue Session kennt.",
    keywords: "projektwissen wissen notizen gedächtnis memory dokumentation wissensbasis",
  },
  en: {
    title: "Project knowledge",
    lead: "Decisions and pitfalls of the project that every new session knows.",
    keywords: "project knowledge notes memory documentation knowledge base",
  },
  sections: [
    {
      id: "what",
      de: {
        title: "Was Projektwissen ist",
        keywords: "wozu wissen unterschied claude.md memory ki vergisst merken gedächtnis zwischen sessions kontext",
        body: [
          "Eine neue Session weiß nichts von früheren. Im Projektwissen steht, was sie trotzdem wissen soll: warum etwas so entschieden wurde und was schon schiefging. Was im Code nachzulesen ist, gehört nicht hinein.",
          "Die KI legt die Einträge während der Arbeit selbst an. Du musst nichts einrichten. Die Einträge liegen im Repository, gelten also für dein Team und für alle Anbieter, anders als das eigene Gedächtnis von Claude Code.",
          "Unterschied zur `CLAUDE.md`: [Regeln](rules) gelten immer und stehen ganz im Kontext. Vom Projektwissen kennt die KI zu Beginn nur die Titel und liest einen Eintrag, wenn sie ihn braucht.",
        ],
      },
      en: {
        title: "What project knowledge is",
        keywords: "what for knowledge difference claude.md memory ai forgets remember between sessions context",
        body: [
          "A new session knows nothing about earlier ones. The project knowledge holds what it should know anyway: why something was decided and what went wrong before. What can be looked up in the code does not belong there.",
          "The AI creates the entries itself while it works. You do not have to set anything up. The entries live in the repository, so they apply to your team and to all providers, unlike Claude Code's own memory.",
          "The difference from `CLAUDE.md`: [rules](rules) always apply and are fully in the context. Of the project knowledge the AI only knows the titles at the start and reads an entry when it needs it.",
        ],
      },
    },
    {
      id: "sessions",
      de: {
        title: "Wie Sessions das Wissen bekommen",
        keywords: "index beim start knowledge_search knowledge_read ki liest wissen codex antigravity agenten bekommen wissen merk dir das",
        body: [
          "Zu Beginn jeder Session gibt FORGE der KI einen Index: Titel und Tags der Einträge, bei wenigen Einträgen auch die Zusammenfassungen. Passende Einträge liest sie nach. Bei vielen Einträgen stehen die neuesten im Index, die übrigen findet sie über die Suche.",
          "Das gilt für Claude Code, Codex und Antigravity. [Parallele Agenten](agents) benutzen dasselbe Wissen wie ihr Projekt.",
          "Du kannst die KI auch bitten, etwas festzuhalten:",
          { code: "Speichere im Projektwissen, warum wir die Preise in Cent speichern." },
          { note: "Gute Titel helfen: Am Titel erkennt die KI, ob sie einen Eintrag braucht." },
        ],
      },
      en: {
        title: "How sessions get the knowledge",
        keywords: "index at start knowledge_search knowledge_read ai reads knowledge codex antigravity agents get knowledge remember this",
        body: [
          "At the start of every session FORGE gives the AI an index: titles and tags of the entries, with few entries also the summaries. It reads matching entries itself. With many entries, the index holds the newest ones and the AI finds the rest by searching.",
          "This applies to Claude Code, Codex and Antigravity. [Parallel agents](agents) use the same knowledge as their project.",
          "You can also ask the AI to write something down:",
          { code: "Save in the project knowledge why we store prices in cents." },
          { note: "Good titles help: the AI tells from the title whether it needs an entry." },
        ],
      },
    },
    {
      id: "switch",
      de: {
        title: "Für ein Projekt ausschalten",
        keywords: "projektwissen abschalten deaktivieren einschalten aus an pro projekt kein wissen speichern",
        body: [
          "Projektwissen ist in jedem Projekt an. Ausschalten kannst du es in den **Projekteinstellungen** unter **Projektwissen nutzen**, per Rechtsklick auf das Projekt oder mit [[Strg+K]].",
          "Sessions, die du danach startest, lesen und schreiben keine Einträge. Vorhandene bleiben liegen und gelten wieder, sobald du es einschaltest.",
        ],
      },
      en: {
        title: "Switch it off for a project",
        keywords: "disable project knowledge turn off on per project do not save knowledge",
        body: [
          "Project knowledge is on in every project. You can switch it off in the **project settings** under **Use project knowledge**, by right-clicking the project or with [[Ctrl+K]].",
          "Sessions you start afterwards neither read nor write entries. Existing ones stay and apply again as soon as you switch it on.",
        ],
      },
    },
    {
      id: "edit",
      de: {
        title: "Einträge anlegen, bearbeiten und löschen",
        keywords: "neuer eintrag erstellen wissen bearbeiten löschen durchsuchen titel tags zusammenfassung eintrag wurde inzwischen geändert",
        body: [
          {
            steps: [
              "Öffne im Projekt den Reiter **Wissen** und klicke auf das Plus, **Neuer Eintrag**.",
              "Gib Titel und Tags ein. Die **Zusammenfassung** ist ein Satz: worum es geht und wann man den Eintrag braucht.",
              "Schreib den Inhalt in Markdown und klicke auf **Speichern**.",
            ],
          },
          "Vorhandene Einträge änderst du über **Bearbeiten**. Hat die KI den Eintrag inzwischen geändert, warnt FORGE: **Neu laden** verwirft deine Änderungen, **Speichern** überschreibt die neue Fassung.",
          { warn: "Einträge liegen im Repository. Schreib keine Passwörter oder Schlüssel hinein." },
        ],
      },
      en: {
        title: "Create, edit and delete entries",
        keywords: "new entry create edit knowledge delete search title tags summary entry was changed in the meantime",
        body: [
          {
            steps: [
              "Open the **Knowledge** tab in the project and click the plus, **New entry**.",
              "Enter title and tags. The **Summary** is one sentence: what the entry is about and when it is needed.",
              "Write the content in Markdown and click **Save**.",
            ],
          },
          "You change existing entries with **Edit**. If the AI changed the entry in the meantime, FORGE warns you: **Reload** discards your changes, **Save** overwrites the new version.",
          { warn: "Entries are in the repository. Do not write passwords or keys into them." },
        ],
      },
    },
    {
      id: "merge",
      de: {
        title: "Einträge zusammenführen",
        keywords: "wissen aufräumen doppelte einträge überschneidung zusammenlegen merge zu viele einträge duplikate",
        body: [
          "**Einträge zusammenführen** im Reiter **Wissen** räumt auf: Die KI sucht Einträge zum selben Thema und macht aus jeder Gruppe einen. Schließt du das Fenster, geht es im Hintergrund weiter.",
          "Willst du die Einträge selbst bestimmen, öffne einen Eintrag und klicke dort auf **Zusammenführen**. Du wählst, welcher bleibt und welche darin aufgehen, und prüfst den Entwurf der KI, bevor etwas gespeichert wird.",
          "Alte Fassungen findest du im Git, wenn sie vorher committet waren.",
        ],
      },
      en: {
        title: "Merge entries",
        keywords: "tidy up knowledge duplicate entries overlap combine merge too many entries duplicates",
        body: [
          "**Merge entries** in the **Knowledge** tab tidies up: the AI looks for entries on the same topic and turns each group into one. If you close the window, it continues in the background.",
          "To choose the entries yourself, open an entry and click **Merge** there. You pick which one stays and which ones go into it, and check the AI's draft before anything is saved.",
          "You find old versions in Git if they were committed before.",
        ],
      },
    },
    {
      id: "outdated",
      de: {
        title: "Veraltete Einträge",
        keywords: "automatisch korrigieren selbst reparieren verweis fehlt verweise fehlen veraltet stale prüfen korrigieren datei gibt es nicht mehr als geprüft markieren falscher eintrag",
        body: [
          "FORGE prüft, ob die Dateien und Bezeichner, die ein Eintrag nennt, noch im Projekt sind. Fehlt etwas, steht dort **1 Verweis fehlt**. Die KI sieht den Hinweis beim Lesen auch.",
          {
            head: ["Aktion", "Wirkung"],
            rows: [
              ["**Mit der KI prüfen**", "Die KI korrigiert die Verweise. Gespeichert wird erst, wenn du den Entwurf mit **Übernehmen** bestätigst."],
              ["**Als geprüft markieren**", "Der Eintrag stimmt. FORGE meldet diese Verweise nicht mehr."],
              ["**Verweise prüfen**", "Startet die Prüfung neu, per Rechtsklick auf den Eintrag."],
            ],
          },
          "Der Filter über der Liste zeigt nur Einträge mit fehlenden Verweisen.",
          "FORGE hält das Wissen auch von selbst richtig: Nach einem Durchlauf sieht es höchstens alle 20 Minuten nach, welche Einträge auf Gelöschtes verweisen und bei welchen sich der beschriebene Code geändert hat. Die KI vergleicht diese Einträge mit dem Code und berichtigt, was nicht mehr stimmt. Der Chat zeigt jede Berichtigung. Das Nachsehen kostet keine Tokens, verglichen werden höchstens 24 Einträge am Tag je Projekt. Verglichen wird mit dem letzten Commit, dafür braucht das Projekt Git. Abschalten kannst du das unter **Einstellungen > Sessions** mit **Projektwissen selbst korrigieren**.",
        ],
      },
      en: {
        title: "Outdated entries",
        keywords: "automatic correct itself reference missing references outdated stale check correct file no longer exists mark as checked wrong entry",
        body: [
          "FORGE checks whether the files and identifiers an entry names are still in the project. If something is missing, it says **1 reference missing**. The AI sees the notice when reading, too.",
          {
            head: ["Action", "Effect"],
            rows: [
              ["**Check with the AI**", "The AI corrects the references. Nothing is saved until you confirm the draft with **Apply**."],
              ["**Mark as checked**", "The entry is correct. FORGE no longer reports these references."],
              ["**Check references**", "Runs the check again, by right-clicking the entry."],
            ],
          },
          "The filter above the list shows only entries with missing references.",
          "FORGE also keeps the knowledge right on its own: after a turn it looks, at most every 20 minutes, which entries refer to deleted things and which describe code that has changed. The AI compares these entries with the code and corrects what no longer holds. The chat shows every correction. Looking costs no tokens, at most 24 entries a day per project are compared. The comparison is with the last commit, so the project needs Git. You can switch this off under **Settings > Sessions** with **Correct project knowledge automatically**.",
        ],
      },
    },
    {
      id: "files",
      de: {
        title: "Wo das Wissen liegt",
        keywords: ".forge/knowledge ordner markdown dateien speicherort git committen team teilen gitignore",
        body: [
          "Jeder Eintrag ist eine Markdown-Datei in `.forge/knowledge` im Projekt. Titel, Tags und Zusammenfassung stehen im Kopf der Datei.",
          "Committest du den Ordner, hat jeder im Team dasselbe Wissen. Du kannst die Dateien auch in deinem Editor anlegen und ändern, FORGE liest sie ein.",
        ],
      },
      en: {
        title: "Where the knowledge is stored",
        keywords: ".forge/knowledge folder markdown files location git commit team share gitignore",
        body: [
          "Every entry is a Markdown file in `.forge/knowledge` in the project. Title, tags and summary are at the top of the file.",
          "If you commit the folder, everyone on the team has the same knowledge. You can also create and change the files in your own editor, FORGE reads them.",
        ],
      },
    },
  ],
});
