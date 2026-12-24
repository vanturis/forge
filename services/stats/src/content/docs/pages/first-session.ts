import { definePage } from "../types";

export default definePage({
  de: {
    title: "Erstes Projekt und erste Session",
    lead: "Vom leeren FORGE bis zum fertigen Commit.",
    keywords: "anfangen loslegen tutorial schnellstart anleitung erste schritte beginnen einsteiger quickstart",
  },
  en: {
    title: "First project and first session",
    lead: "From an empty FORGE to a finished commit.",
    keywords: "begin tutorial quick start guide first steps beginner getting started",
  },
  sections: [
    {
      id: "add-project",
      de: {
        title: "Projekt hinzufügen",
        keywords: "projekt anlegen importieren klonen ordner öffnen neues projekt repository github url create import clone open folder strg+o",
        body: [
          "Klick in der Navigation neben **Geöffnet** auf das Plus oder drück [[Strg+O]]. Es gibt drei Wege:",
          {
            head: ["Reiter", "Wofür"],
            rows: [
              ["**Ordner importieren**", "Ein Projekt, das schon auf deinem Rechner liegt."],
              ["**Neu anlegen**", "Ein leerer Ordner. Struktur und README erstellt die KI in der ersten Session."],
              ["**Repository klonen**", "Von GitHub oder über eine Git-Adresse. Bist du bei GitHub angemeldet, stehen deine Repositories zur Auswahl."],
            ],
          },
          "Lass **Mit Git** eingeschaltet, wenn du Änderungen prüfen und committen willst. Ohne Git fehlen auch die parallelen Agenten. Mehr unter [Projekte](projects).",
        ],
      },
      en: {
        title: "Add a project",
        keywords: "create project import clone open folder new project repository github url ctrl+o anlegen",
        body: [
          "Click the plus next to **Open** in the navigation or press [[Ctrl+O]]. There are three ways:",
          {
            head: ["Tab", "What for"],
            rows: [
              ["**Import folder**", "A project that is already on your computer."],
              ["**Create new**", "An empty folder. The AI sets up structure and README in the first session."],
              ["**Clone repository**", "From GitHub or a Git address. If you are signed in to GitHub, you can pick from your repositories."],
            ],
          },
          "Leave **With Git** selected if you want to review and commit changes. Without Git there are no parallel agents either. More under [Projects](projects).",
        ],
      },
    },
    {
      id: "first-message",
      de: {
        title: "Die erste Nachricht schicken",
        keywords: "prompt schreiben chat starten senden auftrag geben modell wählen enter was soll ich schreiben",
        body: [
          {
            steps: [
              "Öffne das Projekt. FORGE zeigt den Chat einer neuen Session.",
              "Wähl unter dem Eingabefeld Anbieter und Modell, wenn du etwas anderes als den Standard willst.",
              "Schreib, was du haben willst, und drück [[Enter]]. Eine neue Zeile machst du mit [[Umschalt+Enter]].",
            ],
          },
          "Sag, was am Ende da sein soll und woran man merkt, dass es stimmt. Zum Beispiel:",
          { code: "Bau auf der Startseite ein Kontaktformular mit Name, E-Mail und Nachricht. Leere Felder sollen eine Fehlermeldung zeigen. Schreib einen Test dafür." },
          "Bilder und Dateien ziehst du ins Eingabefeld. Alles dazu steht unter [Eingabefeld](composer).",
        ],
      },
      en: {
        title: "Send the first message",
        keywords: "write prompt start chat send task choose model enter what should i write",
        body: [
          {
            steps: [
              "Open the project. FORGE shows the chat of a new session.",
              "Below the input field choose provider and model if you want something other than the default.",
              "Write what you want and press [[Enter]]. [[Shift+Enter]] inserts a new line.",
            ],
          },
          "Say what should be there in the end and how to tell that it is right. For example:",
          { code: "Add a contact form with name, email and message to the home page. Empty fields should show an error. Write a test for it." },
          "Drag images and files into the input field. Everything about it is under [Input field](composer).",
        ],
      },
    },
    {
      id: "follow",
      de: {
        title: "Mitlesen, eingreifen und freigeben",
        keywords: "erlauben ablehnen freigabe stoppen abbrechen esc während der arbeit schreiben unterbrechen wartet auf freigabe approve deny stop",
        body: [
          "Du siehst jeden Schritt im Chat: gelesene Dateien, Änderungen, Befehle und ihre Ausgabe.",
          {
            list: [
              "**Etwas ergänzen:** Schreib einfach weiter. Die KI übernimmt die Nachricht beim nächsten Schritt.",
              "**Stoppen:** Drück [[Esc]] im Eingabefeld.",
              "**Freigeben:** Fragt die KI um Erlaubnis, wählst du **Erlauben**, **Für Session erlauben** oder **Ablehnen**.",
            ],
          },
          "Ob die KI überhaupt fragt, hängt vom Rechteprofil ab. Neue Projekte starten in Autonomous, dort fragt sie nicht. Du änderst es in der Projektleiste oben, siehe [Rechteprofile](permissions).",
          { note: "Wartet eine Session auf dich, siehst du das auch auf der Startseite unter **Wartet auf dich** und kannst dort antworten." },
        ],
      },
      en: {
        title: "Follow, step in and approve",
        keywords: "allow deny approval stop cancel esc write while working interrupt waiting for approval",
        body: [
          "You see every step in the chat: files read, changes, commands and their output.",
          {
            list: [
              "**Add something:** just keep writing. The AI picks the message up at its next step.",
              "**Stop:** press [[Esc]] in the input field.",
              "**Approve:** when the AI asks for permission, choose **Allow**, **Allow for session** or **Deny**.",
            ],
          },
          "Whether the AI asks at all depends on the permission profile. New projects start in Autonomous, where it does not ask. You change it in the project bar at the top, see [Permission profiles](permissions).",
          { note: "When a session waits for you, the home page shows it under **Waiting for you**, and you can answer there." },
        ],
      },
    },
    {
      id: "review-and-commit",
      de: {
        title: "Ergebnis prüfen und committen",
        keywords: "commit erstellen diff ansehen änderungen prüfen commit-nachricht speichern versionieren push git reiter",
        body: [
          {
            steps: [
              "Öffne den Reiter **Git** ([[Strg+3]]) und dort **Änderungen**.",
              "Klick eine Datei an, um den Diff zu sehen.",
              "Wähl die Dateien aus, die in den Commit sollen.",
              "Schreib eine Nachricht oder lass sie mit dem Knopf im Feld von der KI erzeugen.",
              "Klick auf **Commit erstellen**, prüf die Liste und bestätige mit **Committen**.",
            ],
          },
          "FORGE committet nur die ausgewählten Dateien und pusht dabei nichts. Alles Weitere steht unter [Git](git).",
          "Soll FORGE nach jedem Durchlauf selbst committen? Das schaltest du je Projekt ein, siehe [Automatik](automation).",
        ],
      },
      en: {
        title: "Review the result and commit",
        keywords: "create commit view diff review changes commit message save version push git tab",
        body: [
          {
            steps: [
              "Open the **Git** tab ([[Ctrl+3]]) and there **Changes**.",
              "Click a file to see its diff.",
              "Select the files that belong in the commit.",
              "Write a message or let the AI generate it with the button in the field.",
              "Click **Create commit**, check the list and confirm with **Commit**.",
            ],
          },
          "FORGE commits only the selected files and pushes nothing. Everything else is under [Git](git).",
          "Should FORGE commit by itself after every run? You turn that on per project, see [Automation](automation).",
        ],
      },
    },
    {
      id: "next",
      de: {
        title: "Wie es weitergeht",
        keywords: "nächste schritte weiterlernen tipps empfehlung",
        body: [
          {
            list: [
              "Neue Aufgabe, neue Session: [[Strg+N]]. So bleibt der Verlauf kurz. Siehe [Sessions](sessions).",
              "Mehrere Aufgaben gleichzeitig: [Parallele Agenten](agents).",
              "Web-App direkt in FORGE starten und ansehen lassen: [Dev-Tools](dev-tools) und [Vorschau](preview).",
              "Regeln, die für jede Session gelten: [Regeln](rules).",
              "Etwas wiederfinden: [Suche](search).",
            ],
          },
        ],
      },
      en: {
        title: "Where to go next",
        keywords: "next steps learn more tips recommendation",
        body: [
          {
            list: [
              "New task, new session: [[Ctrl+N]]. This keeps the history short. See [Sessions](sessions).",
              "Several tasks at the same time: [Parallel agents](agents).",
              "Start your web app in FORGE and let the AI look at it: [Dev tools](dev-tools) and [Preview](preview).",
              "Rules that apply to every session: [Rules](rules).",
              "Find something again: [Search](search).",
            ],
          },
        ],
      },
    },
  ],
});
