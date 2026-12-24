import { definePage } from "../types";

export default definePage({
  de: {
    title: "Prompt-Vorlagen",
    lead: "Speichere Aufträge, die du immer wieder schickst, und ruf sie mit # im Eingabefeld ab.",
    keywords: "vorlagen textbausteine snippets makros wiederkehrende aufträge raute",
  },
  en: {
    title: "Prompt templates",
    lead: "Save tasks you send again and again, and call them up with # in the input.",
    keywords: "templates snippets macros recurring tasks hash saved prompts",
  },
  sections: [
    {
      id: "create",
      de: {
        title: "Vorlage anlegen",
        keywords: "neue vorlage erstellen speichern prompt merken nachricht als vorlage speichern global projekt",
        body: [
          "Am schnellsten aus einer eigenen Nachricht: Rechtsklick darauf, dann **Als Vorlage speichern**. Oder von Anfang an:",
          {
            steps: [
              "Öffne **Einstellungen > Vorlagen** und klick auf **Neue Vorlage**.",
              "Gib ihr einen Namen, zum Beispiel „Review vor Release“.",
              "Wähle unter **Gilt für**, ob sie überall (**Global**) oder nur in einem Projekt gilt.",
              "Schreib den Text. Die Beschreibung ist optional und hilft bei der Suche.",
              "Klick auf **Anlegen**.",
            ],
          },
          "Vorlagen eines Projekts gelten auch für seine [Agenten](agents).",
        ],
      },
      en: {
        title: "Create a template",
        keywords: "new template create save remember prompt save message as template global project",
        body: [
          "The fastest way is one of your own messages: right-click it, then **Save as template**. Or from scratch:",
          {
            steps: [
              "Open **Settings > Templates** and click **New template**.",
              "Give it a name, for example “Pre-release review”.",
              "Choose under **Applies to** whether it applies everywhere (**Global**) or only in one project.",
              "Write the text. The description is optional and helps with the search.",
              "Click **Create**.",
            ],
          },
          "Templates of a project also apply to its [agents](agents).",
        ],
      },
    },
    {
      id: "placeholders",
      de: {
        title: "Platzhalter",
        keywords: "variablen felder geschweifte klammern {datei} {projekt} {branch} {datum} ausfüllen automatisch einsetzen",
        body: [
          "Wörter in geschweiften Klammern sind Felder. FORGE fragt sie ab, bevor die Nachricht rausgeht:",
          { code: "Prüfe {datei} auf Fehler bei {thema} und schreib Tests dazu." },
          "Diese Platzhalter füllt FORGE vor, wenn es den Wert kennt. Du kannst ihn ändern:",
          {
            head: ["Platzhalter", "Wert"],
            rows: [
              ["`{projekt}` oder `{project}`", "Name des Projekts"],
              ["`{branch}`", "Aktueller Branch"],
              ["`{datei}` oder `{file}`", "Die Datei, um die es gerade geht"],
              ["`{datum}` oder `{date}`", "Heutiges Datum"],
            ],
          },
          "Ein Name besteht aus Buchstaben, Ziffern, `_` und `-`, ohne Leerzeichen. Code wie `{ a: 1 }` gilt deshalb nicht als Platzhalter.",
        ],
      },
      en: {
        title: "Placeholders",
        keywords: "variables fields curly braces {file} {project} {branch} {date} fill in automatically",
        body: [
          "Words in curly braces are fields. FORGE asks for them before the message goes out:",
          { code: "Check {file} for errors in {topic} and write tests for it." },
          "FORGE fills in these placeholders when it knows the value. You can change it:",
          {
            head: ["Placeholder", "Value"],
            rows: [
              ["`{project}` or `{projekt}`", "Name of the project"],
              ["`{branch}`", "Current branch"],
              ["`{file}` or `{datei}`", "The file in question"],
              ["`{date}` or `{datum}`", "Today's date"],
            ],
          },
          "A name consists of letters, digits, `_` and `-`, without spaces. Code like `{ a: 1 }` is therefore not a placeholder.",
        ],
      },
    },
    {
      id: "use",
      de: {
        title: "Vorlage benutzen",
        keywords: "anwenden einfügen raute # aufrufen vorschläge beim tippen vorlage anwenden rechtsklick datei",
        body: [
          {
            list: [
              "**Mit `#`:** Tippe `#` am Anfang des Eingabefelds. FORGE listet passende Vorlagen, weitere Wörter filtern. [[Enter]] oder [[Tab]] übernimmt.",
              "**Beim Tippen:** Ähnelt dein Text einer Vorlage, schlägt FORGE sie über dem Feld vor. [[Tab]] übernimmt, [[Esc]] blendet aus.",
              "**Per Rechtsklick:** **Vorlage anwenden** gibt es an Projekten und an Dateien im Dateibaum.",
              "**Über die Suche:** [[Strg+K]] und der Name der Vorlage.",
            ],
          },
          "Hat sie Platzhalter, öffnet sich ein Formular mit Vorschau. **Senden** schickt sie ab, **In den Chat übernehmen** legt den Text zum Bearbeiten ins Eingabefeld.",
        ],
      },
      en: {
        title: "Use a template",
        keywords: "apply insert hash # call up suggestions while typing apply template right click file",
        body: [
          {
            list: [
              "**With `#`:** Type `#` at the start of the input. FORGE lists matching templates, further words filter. [[Enter]] or [[Tab]] takes one over.",
              "**While typing:** If your text resembles a template, FORGE suggests it above the field. [[Tab]] takes it over, [[Esc]] hides it.",
              "**With a right click:** **Apply template** is offered on projects and on files in the file tree.",
              "**Through the search:** [[Ctrl+K]] and the name of the template.",
            ],
          },
          "If it has placeholders, a form with a preview opens. **Send** sends it, **Insert into chat** puts the text into the input for editing.",
        ],
      },
    },
    {
      id: "learning",
      de: {
        title: "Vorlagen automatisch lernen",
        keywords: "gelernt selbst angelegt woher kommt diese vorlage lernen ausschalten jetzt lernen wiederkehrende nachrichten haiku",
        body: [
          "FORGE schaut nach etwa 30 neuen Nachrichten, höchstens alle 6 Stunden, welche Aufträge du wiederholst. Ab drei ähnlichen legt es eine Vorlage an, markiert mit **Gelernt**. Das ist standardmäßig an.",
          {
            list: [
              "**Ausschalten:** **Einstellungen > Vorlagen > Vorlagen aus wiederkehrenden Nachrichten lernen**.",
              "**Sofort suchen:** **Jetzt lernen** auf derselben Seite. Es braucht mindestens 20 eigene Nachrichten.",
              "**Löschen:** Eine gelöschte gelernte Vorlage legt FORGE nicht noch einmal an.",
            ],
          },
          "Für die Suche liest ein kleines Modell deine letzten Nachrichten. Das zählt wie andere kurze Aufrufe zu deinem Abo. Bekannte Muster für Passwörter und Schlüssel maskiert FORGE vorher.",
        ],
      },
      en: {
        title: "Learn templates automatically",
        keywords: "learned created by itself where does this template come from switch off learning learn now recurring messages haiku",
        body: [
          "After about 30 new messages, and at most every 6 hours, FORGE checks which tasks you repeat. From three similar ones on, it creates a template marked **Learned**. This is on by default.",
          {
            list: [
              "**Switch off:** **Settings > Templates > Learn templates from recurring messages**.",
              "**Look right away:** **Learn now** on the same page. It needs at least 20 messages of your own.",
              "**Delete:** FORGE does not create a deleted learned template again.",
            ],
          },
          "For this, a small model reads your recent messages. Like other short calls, it counts towards your plan. FORGE masks known patterns of passwords and keys first.",
        ],
      },
    },
    {
      id: "manage",
      de: {
        title: "Sortieren, ändern, löschen",
        keywords: "reihenfolge bearbeiten vorlage löschen verwalten synchronisieren andere pcs backup",
        body: [
          "Unter **Einstellungen > Vorlagen** bearbeitest und löschst du Vorlagen und änderst ihre Reihenfolge. In dieser Reihenfolge erscheinen sie auch nach `#`.",
          "Mit der [Synchronisierung](sync) gelten Vorlagen auf allen deinen PCs. Eine gelöschte verschwindet dann auch dort. Das [Backup](backup) enthält sie ebenfalls.",
        ],
      },
      en: {
        title: "Sort, change, delete",
        keywords: "order edit template delete manage sync other computers backup",
        body: [
          "Under **Settings > Templates** you edit and delete templates and change their order. They appear in the same order after `#`.",
          "With [sync](sync), templates apply on all your PCs. A deleted one disappears there too. The [backup](backup) contains them as well.",
        ],
      },
    },
  ],
});
