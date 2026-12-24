import { definePage } from "../types";

export default definePage({
  de: {
    title: "Rechteprofile und Freigaben",
    lead: "Lege fest, was die KI ohne Rückfrage darf, und beantworte ihre Anfragen im Chat oder auf der Startseite.",
    keywords: "berechtigungen rechte permissions erlaubnis nachfragen kontrolle sicherheit",
  },
  en: {
    title: "Permission profiles and approvals",
    lead: "Decide what the AI may do without asking and answer its requests in the chat or on the home page.",
    keywords: "permissions rights allow ask control security berechtigungen",
  },
  sections: [
    {
      id: "profiles",
      de: {
        title: "Die vier Profile",
        keywords: "safe balanced auto autonomous unterschied welches profil bypass permissions acceptEdits sicher ohne nachfragen modus klassifikator auto mode",
        body: [
          {
            head: ["Profil", "Dateien ändern", "Befehle ausführen", "Besonderheit"],
            rows: [
              ["**Safe**", "mit Freigabe", "mit Freigabe", "Keine Web-Tools. **Für Session erlauben** gibt es hier nicht."],
              ["**Balanced**", "im Projekt automatisch", "mit Freigabe", "Außerhalb des Projektordners fragt die KI."],
              ["**Auto**", "Claude Code entscheidet", "Claude Code entscheidet", "Claude Code prüft jede Aktion selbst und fragt nur, wenn es unsicher ist."],
              ["**Autonomous**", "automatisch", "automatisch", "Keine Rückfragen. Standard für neue Projekte."],
            ],
          },
          "Die [Sperrliste](blocklist) gilt in jedem Profil. In Auto und Autonomous ändern die Datei-Werkzeuge außerdem nichts außerhalb des Projektordners.",
          { warn: "In Autonomous laufen Befehle ohne Nachfrage und mit deinen Benutzerrechten. Wähle für Projekte, denen du nicht vertraust, Safe oder Balanced." },
          { note: "**Auto** steht nur zur Wahl, wenn Claude Code es für dein Konto anbietet. Codex und Antigravity haben diese Prüfung nicht: Dort gehen Dateiänderungen im Projekt durch, Befehle brauchen deine Freigabe. Befehle, die nur lesen, laufen bei ihnen in jedem Profil ohne Rückfrage." },
        ],
      },
      en: {
        title: "The four profiles",
        keywords: "safe balanced auto autonomous difference which profile bypass permissions acceptEdits without asking mode classifier auto mode yolo",
        body: [
          {
            head: ["Profile", "Change files", "Run commands", "Good to know"],
            rows: [
              ["**Safe**", "with approval", "with approval", "No web tools. **Allow for session** is not offered here."],
              ["**Balanced**", "automatic in the project", "with approval", "Outside the project folder the AI asks."],
              ["**Auto**", "Claude Code decides", "Claude Code decides", "Claude Code checks each action itself and only asks when unsure."],
              ["**Autonomous**", "automatic", "automatic", "No questions. Default for new projects."],
            ],
          },
          "The [blocklist](blocklist) applies in every profile. In Auto and Autonomous the file tools also change nothing outside the project folder.",
          { warn: "In Autonomous, commands run without a question and with your user permissions. Choose Safe or Balanced for projects you do not trust." },
          { note: "**Auto** can only be chosen if Claude Code offers it for your account. Codex and Antigravity do not have this check: there, file changes in the project go through and commands need your approval. Commands that only read run without a question in every profile with these two." },
        ],
      },
    },
    {
      id: "change-profile",
      de: {
        title: "Profil einstellen",
        keywords: "profil ändern wechseln standard neue projekte einstellung projekteinstellungen immer nachfragen keine rückfragen mehr permission-profil",
        body: [
          "Für ein einzelnes Projekt:",
          {
            steps: [
              "Öffne das Projekt und dort den Reiter **Einstellungen**.",
              "Wähle **Berechtigungen**.",
              "Klicke unter **Permission-Profil** auf ein Profil. Es gilt sofort, auch für laufende Sessions. Ein aktiver Plan-Modus bleibt an.",
            ],
          },
          "Für neue Projekte wählst du das Profil unter **Einstellungen > Sessions > Profil für neue Projekte**. Bestehende Projekte behalten ihres.",
        ],
      },
      en: {
        title: "Set the profile",
        keywords: "change profile switch default new projects setting project settings always ask stop asking permission profile",
        body: [
          "For a single project:",
          {
            steps: [
              "Open the project and go to its **Settings** tab.",
              "Choose **Permissions**.",
              "Click a profile under **Permission profile**. It applies immediately, also to running sessions. An active plan mode stays on.",
            ],
          },
          "For new projects, choose the profile under **Settings > Sessions > Profile for new projects**. Existing projects keep theirs.",
        ],
      },
    },
    {
      id: "approvals",
      de: {
        title: "Freigaben beantworten",
        keywords: "freigabe erlauben ablehnen anfrage wartet auf freigabe für session erlauben bestätigen button approve deny startseite wartet auf dich",
        body: [
          "Braucht die KI eine Erlaubnis, hält sie an und zeigt im Chat eine Karte mit dem Befehl oder der Änderung.",
          {
            head: ["Knopf", "Wirkung"],
            rows: [
              ["**Erlauben**", "Gilt für diesen einen Aufruf."],
              ["**Für Session erlauben**", "Gleichartige Aufrufe laufen in dieser Session ohne weitere Rückfrage. Nicht im Profil Safe."],
              ["**Ablehnen**", "Der Aufruf wird nicht ausgeführt. Eine Begründung ist freiwillig, die KI bekommt sie mit."],
            ],
          },
          "Die Startseite sammelt offene Anfragen aller Sessions unter **Wartet auf dich**. Du beantwortest sie dort mit denselben Karten. **Zum Chat** öffnet die Session.",
          { note: "Will die KI außerhalb des Projektordners schreiben, steht das als Warnung auf der Karte." },
          "Meldungen und Töne für Freigaben stellst du unter [Hinweise und Töne](notifications) ein. Auf Wunsch [ruft FORGE dich an](phone).",
        ],
      },
      en: {
        title: "Answer approvals",
        keywords: "approval allow deny request waiting for approval allow for session confirm button approve home page waiting for you",
        body: [
          "When the AI needs permission, it stops and shows a card in the chat with the command or the change.",
          {
            head: ["Button", "Effect"],
            rows: [
              ["**Allow**", "Applies to this one call."],
              ["**Allow for session**", "Calls of the same kind run in this session without another question. Not in the Safe profile."],
              ["**Deny**", "The call is not run. A reason is optional, the AI gets to read it."],
            ],
          },
          "The home page collects the open requests of all sessions under **Waiting for you**. You answer them there with the same cards. **Open chat** opens the session.",
          { note: "If the AI wants to write outside the project folder, the card shows a warning." },
          "Set notifications and sounds for approvals under [Notices and sounds](notifications). If you like, [FORGE calls you](phone).",
        ],
      },
    },
    {
      id: "questions",
      de: {
        title: "Rückfragen der KI",
        keywords: "frage beantworten claude fragt auswahl optionen eigene antwort überspringen AskUserQuestion mcp rückfrage",
        body: [
          "Ist etwas unklar, stellt die KI eine **Rückfrage** mit Antworten zur Auswahl. Wähle eine oder tippe unter **Eigene Antwort** eine andere und klicke auf **Antworten**. Mit **Überspringen** lässt du die Frage offen.",
          "Auch ein MCP-Server kann nach Angaben fragen. Die Karte nennt den Server. Du füllst die Felder aus und klickst auf **Senden** oder auf **Ablehnen**.",
        ],
      },
      en: {
        title: "Questions from the AI",
        keywords: "answer question claude asks choices options own answer skip AskUserQuestion mcp elicitation",
        body: [
          "If something is unclear, the AI asks a **question** with answers to choose from. Pick one or type another under **Your own answer**, then click **Answer**. With **Skip** you leave the question open.",
          "An MCP server can ask for input too. The card names the server. Fill in the fields and click **Send** or **Decline**.",
        ],
      },
    },
    {
      id: "plan-mode",
      de: {
        title: "Plan-Modus",
        keywords: "planen erst planen plan annehmen überarbeiten nur lesen nichts ändern plan mode vorher konzept",
        body: [
          "Im Plan-Modus liest die KI nur und schreibt einen Plan. Geändert wird nichts, bis du ihn annimmst.",
          {
            steps: [
              "Schalte im Eingabefeld **Planen** ein und schicke deinen Auftrag.",
              "Lies den Plan auf der Karte **Plan zur Freigabe**.",
              "Klicke auf **Plan annehmen**. Die KI setzt ihn dann mit dem Rechteprofil des Projekts um.",
              "Passt etwas nicht, klicke auf **Überarbeiten**, schreib, was sich ändern soll, und klicke auf **Feedback senden**.",
            ],
          },
          "Soll jede neue Session eines Projekts so beginnen, schalte in den Projekteinstellungen unter **Automatik** den Punkt **Erst planen** ein.",
        ],
      },
      en: {
        title: "Plan mode",
        keywords: "plan first accept plan revise read only change nothing concept before planen",
        body: [
          "In plan mode the AI only reads and writes a plan. Nothing is changed until you accept it.",
          {
            steps: [
              "Switch on **Plan** in the input field and send your task.",
              "Read the plan on the card **Plan for approval**.",
              "Click **Accept plan**. The AI then carries it out with the project's permission profile.",
              "If something is off, click **Revise**, write what should change and click **Send feedback**.",
            ],
          },
          "To start every new session of a project like this, switch on **Plan first** under **Automation** in the project settings.",
        ],
      },
    },
    {
      id: "project-limits",
      de: {
        title: "Ein Projekt weiter einschränken",
        keywords: "tags no-network project-files-only sandbox-only no-prompts ohne internet offline nur projektordner autonomous sperren verbieten unbeaufsichtigt",
        body: [
          "In den Projekteinstellungen unter **Automatik** gibt es Schalter, die zusätzlich zum Profil gelten. FORGE speichert sie als Tags des Projekts.",
          {
            head: ["Schalter", "Tag", "Wirkung"],
            rows: [
              ["**Ohne Internet**", "`no-network`", "Die KI bekommt keine Web-Tools (WebFetch, WebSearch)."],
              ["**Dateien nur im Projekt**", "`project-files-only`", "Claudes Datei-Werkzeuge lesen und schreiben nur im Projektordner. Gilt ab dem nächsten Start einer Session."],
              ["**Ohne Rückfragen**", "`no-prompts`", "Was eine Freigabe bräuchte, wird sofort abgelehnt, und die KI arbeitet weiter. Sie stellt auch keine Fragen. Gilt ab dem nächsten Start und nicht im Plan-Modus."],
              ["**Autonomous sperren**", "`sandbox-only`", "Das Profil Autonomous lässt sich in diesem Projekt nicht wählen."],
            ],
          },
          { warn: "Diese Schalter betreffen die Werkzeuge der KI. Ein Terminal-Befehl wie `curl` kann trotzdem ins Internet oder in andere Ordner. Wer das verhindern will, nimmt Safe oder Balanced und prüft jeden Befehl." },
          "Mit **Ohne Internet** oder **Dateien nur im Projekt** gibt eine Session keine Arbeit an [andere Anbieter](delegation) weiter, weil FORGE beides dort nicht durchsetzen kann.",
        ],
      },
      en: {
        title: "Restrict a project further",
        keywords: "tags no-network project-files-only sandbox-only no-prompts offline no internet only project folder lock autonomous forbid unattended",
        body: [
          "In the project settings under **Automation** there are switches that apply on top of the profile. FORGE stores them as tags of the project.",
          {
            head: ["Switch", "Tag", "Effect"],
            rows: [
              ["**No internet**", "`no-network`", "The AI gets no web tools (WebFetch, WebSearch)."],
              ["**Files only in the project**", "`project-files-only`", "Claude's file tools read and write only in the project folder. Takes effect the next time a session starts."],
              ["**No questions**", "`no-prompts`", "What would need an approval is denied at once and the AI carries on. It asks no questions either. Takes effect at the next start and does not apply in plan mode."],
              ["**Lock Autonomous**", "`sandbox-only`", "The Autonomous profile cannot be chosen in this project."],
            ],
          },
          { warn: "These switches cover the AI's tools. A terminal command such as `curl` can still reach the internet or other folders. To prevent that, use Safe or Balanced and check every command." },
          "With **No internet** or **Files only in the project**, a session hands no work to [other providers](delegation), because FORGE cannot enforce either of them there.",
        ],
      },
    },
  ],
});
