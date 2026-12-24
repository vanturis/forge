import { definePage } from "../types";

export default definePage({
  de: {
    title: "Arbeit weitergeben",
    lead: "Nenne in deiner Nachricht einen anderen Anbieter, und die führende KI gibt ihm seinen Teil der Arbeit.",
    keywords: "codex beauftragen zweite meinung gegenlesen bild erzeugen delegieren andere ki",
  },
  en: {
    title: "Hand work on",
    lead: "Name another provider in your message, and the leading AI gives it its part of the work.",
    keywords: "ask codex second opinion review generate image delegate other ai",
  },
  sections: [
    {
      id: "setup",
      de: {
        title: "Voraussetzung: Anbieter einschalten",
        keywords: "codex ist nicht eingeschaltet einrichten aktivieren anbieter wird nicht erkannt geht nicht tag no-network",
        body: [
          "Codex und Antigravity sind aus, bis du dich unter **Einstellungen > Anbieter** anmeldest. Siehe [Anbieter](providers). Claude Code steht als Helfer bereit, sobald es installiert und eingeschaltet ist.",
          "Nennst du einen Anbieter, der aus ist, zeigt das Eingabefeld das an und bietet **Einrichten**.",
          { note: "In Projekten mit **Ohne Internet** oder **Dateien nur im Projekt** gibt FORGE keine Arbeit weiter, weil es beides in den anderen Programmen nicht durchsetzen kann." },
        ],
      },
      en: {
        title: "Before you start: switch on providers",
        keywords: "codex is not switched on set up activate provider not recognized does not work tag no-network",
        body: [
          "Codex and Antigravity are off until you sign in under **Settings > Providers**. See [Providers](providers). Claude Code is ready as a helper as soon as it is installed and switched on.",
          "If you name a provider that is off, the input says so and offers **Set up**.",
          { note: "In projects with **No internet** or **Files only in the project**, FORGE hands on no work, because it cannot enforce either in the other programs." },
        ],
      },
    },
    {
      id: "name-provider",
      de: {
        title: "Anbieter und Modell nennen",
        keywords: "mach das mit codex mit gemini mit opus schreiben beispiel prompt modell nennen farbig markiert mehrere gleichzeitig tippfehler",
        body: [
          "Schreib den Namen einfach in den Auftrag:",
          { code: "Bau die Tests mit Codex und lass Antigravity das Titelbild erzeugen." },
          {
            list: [
              "FORGE färbt erkannte Namen ein, auch mit Tippfehlern und Varianten wie ChatGPT oder Gemini.",
              "Direkt hinter dem Namen schlägt es Modelle vor. [[Tab]] übernimmt eines.",
              "Unter dem Text steht je Anbieter ein Feld, in dem du das Modell wählst. Ohne Wahl gilt das Modell aus den Einstellungen.",
              "Nennst du mehrere, arbeiten sie gleichzeitig.",
            ],
          },
          "Das geht in jede Richtung: Führt Codex die Session, kann es auch Claude Code beauftragen. Willst du stattdessen die ganze Session übergeben, [wechsle den Anbieter](models).",
        ],
      },
      en: {
        title: "Name provider and model",
        keywords: "do this with codex with gemini with opus example prompt name a model colored several at once typo",
        body: [
          "Just write the name into the task:",
          { code: "Write the tests with Codex and let Antigravity make the title image." },
          {
            list: [
              "FORGE colors the names it recognizes, also with typos and variants such as ChatGPT or Gemini.",
              "Right behind the name it suggests models. [[Tab]] takes one over.",
              "Below the text there is a field per provider where you choose the model. Without a choice, the model from the settings applies.",
              "If you name several, they work at the same time.",
            ],
          },
          "This works in every direction: If Codex leads the session, it can also give work to Claude Code. To hand over the whole session instead, [switch the provider](models).",
        ],
      },
    },
    {
      id: "only-word",
      de: {
        title: "Name nur als Wort verwenden",
        keywords: "nicht beauftragen fälschlich erkannt markierung entfernen ignorieren codex nur erwähnen falscher anbieter",
        body: [
          "Geht es in deinem Text nur um Codex, ohne dass es arbeiten soll, nimm den Namen aus:",
          {
            list: [
              "Rechtsklick auf das farbige Wort, dann **„Codex“ hier nur als Wort verwenden**.",
              "Oder klick beim Feld unter dem Text auf das Kreuz.",
            ],
          },
          "Derselbe Rechtsklick macht es wieder rückgängig.",
        ],
      },
      en: {
        title: "Use a name only as a word",
        keywords: "do not hand on wrongly recognized remove marking ignore only mention codex wrong provider",
        body: [
          "If your text is only about Codex and it should not do any work, take the name out:",
          {
            list: [
              "Right-click the colored word, then **Use “Codex” only as a word here**.",
              "Or click the cross on the field below the text.",
            ],
          },
          "The same right click undoes it.",
        ],
      },
    },
    {
      id: "follow",
      de: {
        title: "Verfolgen und stoppen",
        keywords: "was macht codex gerade fortschritt karte im chat geänderte zeilen diff stoppen abbrechen dauer zeitlimit hängt",
        body: [
          "Jeder Auftrag erscheint als Karte im Chat. Sie zeigt live, was der Anbieter liest, ändert und ausführt, und am Ende seine Antwort und die geänderten Zeilen je Datei. Mit **Stoppen** brichst du ihn ab.",
          {
            head: ["Art", "Endet spätestens nach"],
            rows: [
              ["Frage oder Prüfung", "20 Minuten"],
              ["Aufgabe mit Dateiänderungen", "45 Minuten"],
              ["Bild", "10 Minuten"],
            ],
          },
          "Kommt länger nichts mehr, bricht FORGE früher ab. Danach prüft die führende KI das Ergebnis und berichtet dir. In einem Ordner laufen höchstens vier ändernde Aufträge gleichzeitig.",
        ],
      },
      en: {
        title: "Follow and stop",
        keywords: "what is codex doing progress card in chat changed lines diff stop cancel duration time limit stuck",
        body: [
          "Every job appears as a card in the chat. It shows live what the provider reads, changes and runs, and in the end its answer and the changed lines per file. **Stop** cancels it.",
          {
            head: ["Kind", "Ends after at most"],
            rows: [
              ["Question or check", "20 minutes"],
              ["Task with file changes", "45 minutes"],
              ["Image", "10 minutes"],
            ],
          },
          "If nothing arrives for a longer time, FORGE stops it earlier. After that the leading AI checks the result and reports to you. At most four jobs that change files run in one folder at the same time.",
        ],
      },
    },
    {
      id: "rights",
      de: {
        title: "Was der andere Anbieter darf",
        keywords: "rechte sicherheit freigabe sperrliste gilt nicht schreibzugriff commit push planmodus undo zurücksetzen kosten abo zählt",
        body: [
          {
            list: [
              "**Fragen und Prüfungen** dürfen nur lesen und laufen ohne Rückfrage.",
              "**Aufgaben** dürfen Dateien im Ordner der Session ändern. Dafür gilt dein [Rechteprofil](permissions): Wo die KI für Änderungen fragen muss, fragt FORGE auch hier.",
              "**Git:** Der Auftrag lautet, nicht zu committen, nicht zu pushen und den Branch nicht zu wechseln.",
              "**Planmodus:** Dort gibt die KI nur Fragen weiter, keine Änderungen und keine Bilder.",
            ],
          },
          { warn: "Bei weitergegebener Arbeit wirkt die Sperrliste von FORGE nicht im anderen Programm. Dort begrenzt dessen eigener Schutz, was es tun darf." },
          "Der Auftrag zählt auf das Abo des Anbieters, der ihn ausführt. Inhalte deines Projekts gehen dabei an ihn. **Dateien auf diesen Stand zurücksetzen** nimmt Änderungen aus Arbeit, die Claude Code weitergegeben hat, nicht zurück.",
        ],
      },
      en: {
        title: "What the other provider may do",
        keywords: "rights security approval blocklist does not apply write access commit push plan mode undo reset cost plan counts",
        body: [
          {
            list: [
              "**Questions and checks** may only read and run without asking you.",
              "**Tasks** may change files in the folder of the session. Your [permission profile](permissions) applies: Where the AI has to ask before changes, FORGE asks here too.",
              "**Git:** The job says not to commit, not to push and not to switch the branch.",
              "**Plan mode:** There the AI only hands on questions, no changes and no images.",
            ],
          },
          { warn: "For work that is handed on, the FORGE blocklist does not apply inside the other program. There, its own protection limits what it may do." },
          "The job counts towards the plan of the provider that carries it out. Contents of your project go to that provider. **Reset files to this point** does not take back changes from work Claude Code handed on.",
        ],
      },
    },
    {
      id: "images",
      de: {
        title: "Bilder generieren",
        keywords: "bild erzeugen erstellen grafik icon logo illustration gemini nano banana gpt image vorlage referenzbild format 16:9 bild bearbeiten",
        body: [
          "Bilder macht Codex oder Antigravity über dein Abo dort. Du bittest die KI im Chat darum, oder nimmst den Dialog:",
          {
            steps: [
              "Klick im Eingabefeld auf **Bild generieren**. Den Knopf gibt es, sobald ein Anbieter eingeschaltet ist.",
              "Beschreib das Bild und wähle Anbieter und Format, zum Beispiel **Breit 16:9**.",
              "Füge bei Bedarf bis zu vier **Vorlagen** hinzu, auf denen das neue Bild aufbaut.",
              "Klick auf **Generieren**. Das dauert meist eine halbe bis eine Minute.",
              "**Im Projekt speichern** legt die Datei ab, **In den Chat** hängt sie an die nächste Nachricht, **Weiter bearbeiten** baut darauf auf.",
            ],
          },
          "Ohne Speichern bleibt ein Bild unter **Letzte Bilder** im Datenordner von FORGE und wird nach 30 Tagen gelöscht.",
        ],
      },
      en: {
        title: "Generate images",
        keywords: "create make picture graphic icon logo illustration gemini nano banana gpt image reference format 16:9 edit image",
        body: [
          "Codex or Antigravity makes images with your plan there. You ask the AI for one in the chat, or use the dialog:",
          {
            steps: [
              "Click **Generate image** in the input. The button is there as soon as a provider is switched on.",
              "Describe the image and choose provider and format, for example **Wide 16:9**.",
              "If needed, add up to four **References** the new image builds on.",
              "Click **Generate**. It usually takes half a minute to a minute.",
              "**Save in project** stores the file, **To the chat** attaches it to the next message, **Keep editing** builds on it.",
            ],
          },
          "Without saving, an image stays under **Latest images** in the data folder of FORGE and is deleted after 30 days.",
        ],
      },
    },
  ],
});
