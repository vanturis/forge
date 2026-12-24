import { definePage } from "../types";

export default definePage({
  de: {
    title: "Codex",
    lead: "Codex von OpenAI installieren, mit deinem ChatGPT-Konto anmelden und in FORGE nutzen.",
    keywords: "openai chatgpt gpt codex-cli chatgpt plus chatgpt pro",
  },
  en: {
    title: "Codex",
    lead: "Install Codex from OpenAI, sign in with your ChatGPT account and use it in FORGE.",
    keywords: "openai chatgpt gpt codex cli chatgpt plus chatgpt pro",
  },
  sections: [
    {
      id: "set-up",
      de: {
        title: "Einrichten und anmelden",
        keywords: "codex installieren chatgpt anmelden login einschalten aktivieren openai konto verbinden installation fehlgeschlagen anmeldung fehlgeschlagen not logged in",
        body: [
          "Du brauchst ein ChatGPT-Konto. Einen API-Schlüssel brauchst du nicht.",
          {
            steps: [
              "Öffne **Einstellungen > Anbieter** und suche die Karte **Codex**.",
              "Klicke auf **Installieren**. FORGE lädt das offizielle Installationsprogramm von OpenAI.",
              "Klicke auf **Anmelden** und melde dich im Browser mit deinem ChatGPT-Konto an.",
              "Codex ist jetzt eingeschaltet. Mit dem Schalter auf der Karte schaltest du es aus und wieder ein.",
            ],
          },
          "Die Karte zeigt danach dein Abo, die Version und die genutzten Limits.",
          { warn: "Eingeschaltet gehen Inhalte deiner Projekte an OpenAI, sobald Codex eine Session führt oder von einer beauftragt wird." },
        ],
      },
      en: {
        title: "Set up and sign in",
        keywords: "install codex sign in to chatgpt login switch on enable connect openai account installation failed sign-in failed not logged in",
        body: [
          "You need a ChatGPT account. You do not need an API key.",
          {
            steps: [
              "Open **Settings > Providers** and find the card **Codex**.",
              "Click **Install**. FORGE downloads the official installer from OpenAI.",
              "Click **Sign in** and sign in with your ChatGPT account in the browser.",
              "Codex is switched on now. The switch on the card turns it off and on again.",
            ],
          },
          "The card then shows your plan, the version and the limits used.",
          { warn: "Once switched on, contents of your projects go to OpenAI as soon as Codex leads a session or gets a job from one." },
        ],
      },
    },
    {
      id: "use",
      de: {
        title: "Mit Codex arbeiten",
        keywords: "codex session starten codex führt codex beauftragen mach das mit codex gpt nutzen review",
        body: [
          {
            list: [
              "**Eine Session führen lassen:** Wähle Codex im Modellmenü des Eingabefelds. Für alle neuen Sessions stellst du **Führt neue Sessions** unter **Einstellungen > Anbieter** auf Codex.",
              "**Eine Aufgabe abgeben:** Schreib in einer Session, die jemand anderes führt, zum Beispiel „Mach das mit Codex“. Siehe [Arbeit weitergeben](delegation).",
              "**Änderungen prüfen lassen:** In einer Codex-Session prüft `/review` die Änderungen im Projekt und nennt Fehler nach Wichtigkeit.",
            ],
          },
          "Codex liest die `AGENTS.md` des Projekts. Gibt es keine, nimmt es in FORGE die `CLAUDE.md`. Siehe [Regeln](rules).",
        ],
      },
      en: {
        title: "Work with Codex",
        keywords: "start codex session codex leads give codex a job do this with codex use gpt review",
        body: [
          {
            list: [
              "**Let it lead a session:** choose Codex in the model menu of the input field. For all new sessions set **Leads new sessions** under **Settings > Providers** to Codex.",
              "**Hand it a task:** in a session led by another provider, write for example \"Do this with Codex\". See [Hand over work](delegation).",
              "**Have changes reviewed:** in a Codex session `/review` checks the changes in the project and lists bugs by importance.",
            ],
          },
          "Codex reads the `AGENTS.md` of the project. If there is none, it uses the `CLAUDE.md` in FORGE. See [Rules](rules).",
        ],
      },
    },
    {
      id: "settings",
      de: {
        title: "Modell, Aufwand und Programmpfad",
        keywords: "codex modell ändern gpt modell wählen reasoning effort denkaufwand subagenten pfad codex.exe programm standardmodell",
        body: [
          "Klappe die Karte unter **Einstellungen > Anbieter** mit dem Pfeil auf.",
          {
            head: ["Einstellung", "Wirkung"],
            rows: [
              ["**Modell**", "Für Sessions, die Codex führt, und für Aufträge, bei denen du kein Modell nennst. **Wahl des Anbieters** überlässt es Codex."],
              ["**Aufwand**", "Wie gründlich das Modell nachdenkt. Welche Stufen es gibt, hängt vom Modell ab."],
              ["**Denkaufwand der Subagenten**", "Aufwand der Helfer, die Codex selbst startet."],
              ["**Programm**", "Leer lassen, dann findet FORGE Codex selbst. Sonst der Pfad zum Programm."],
            ],
          },
        ],
      },
      en: {
        title: "Model, effort and program path",
        keywords: "change codex model choose gpt model reasoning effort thinking subagents path codex.exe program default model",
        body: [
          "Open the card under **Settings > Providers** with the arrow.",
          {
            head: ["Setting", "Effect"],
            rows: [
              ["**Model**", "For sessions Codex leads, and for jobs where you name no model. **The provider's choice** leaves it to Codex."],
              ["**Effort**", "How thoroughly the model thinks. Which levels there are depends on the model."],
              ["**Subagent thinking effort**", "Effort of the helpers Codex starts by itself."],
              ["**Program**", "Leave empty and FORGE finds Codex. Otherwise the path to the program."],
            ],
          },
        ],
      },
    },
    {
      id: "account",
      de: {
        title: "Abmelden und Konto wechseln",
        keywords: "codex logout chatgpt konto wechseln anderes konto ausloggen",
        body: [
          {
            steps: [
              "Klappe die Karte **Codex** unter **Einstellungen > Anbieter** auf.",
              "Klicke in der Zeile **Konto** auf **Abmelden**.",
              "Klicke auf **Anmelden** und melde dich mit dem anderen Konto an.",
            ],
          },
          "**Neu prüfen** in derselben Zeile fragt Codex noch einmal nach Anmeldung und Version, zum Beispiel nach einer Anmeldung im Terminal.",
        ],
      },
      en: {
        title: "Sign out and switch account",
        keywords: "codex logout switch chatgpt account other account log out",
        body: [
          {
            steps: [
              "Open the card **Codex** under **Settings > Providers**.",
              "Click **Sign out** in the row **Account**.",
              "Click **Sign in** and sign in with the other account.",
            ],
          },
          "**Check again** in the same row asks Codex once more for sign-in and version, for example after a sign-in in the terminal.",
        ],
      },
    },
    {
      id: "limits",
      de: {
        title: "Besonderheiten und Grenzen",
        keywords: "einschränkungen fast mode sandbox windows zurückspulen ohne git api-key abo limit unterschied zu claude",
        body: [
          {
            list: [
              "**Limits:** Codex zählt auf die Limits deines ChatGPT-Kontos. OpenAI empfiehlt für Automatisierung einen API-Key und äußert sich nicht zur Nutzung des Abos aus anderen Programmen.",
              "**API-Schlüssel:** FORGE startet Codex ohne `OPENAI_API_KEY` und `CODEX_API_KEY`, damit das Abo gilt.",
              "**Fast Mode:** Codex antwortet schneller und verbraucht mehr vom Limit deines ChatGPT-Abos. Zusätzliche Kosten entstehen nicht.",
              "**Zurückspulen:** Dateien setzt FORGE in Codex-Sessions nur in Projekten mit Git zurück.",
              "**Sandbox:** Unter Windows und im Profil Autonomous laufen freigegebene Befehle ohne die Sandbox von Codex. Freigaben und [Sperrliste](blocklist) von FORGE gelten trotzdem.",
            ],
          },
        ],
      },
      en: {
        title: "Special cases and limits",
        keywords: "restrictions fast mode sandbox windows rewind without git api key plan limit difference to claude",
        body: [
          {
            list: [
              "**Limits:** Codex counts towards the limits of your ChatGPT account. OpenAI recommends an API key for automation and says nothing about using the plan from other programs.",
              "**API key:** FORGE starts Codex without `OPENAI_API_KEY` and `CODEX_API_KEY` so that the plan applies.",
              "**Fast Mode:** Codex answers faster and uses more of your ChatGPT plan's limit. It costs nothing extra.",
              "**Rewind:** in Codex sessions FORGE only rewinds files in projects with Git.",
              "**Sandbox:** on Windows and in the Autonomous profile, approved commands run without the sandbox of Codex. The approvals and the [blocklist](blocklist) of FORGE still apply.",
            ],
          },
        ],
      },
    },
    {
      id: "problems",
      de: {
        title: "Fehler beheben",
        keywords: "codex geht nicht codex funktioniert nicht antwortet nicht datei nicht gefunden durchlauf gestoppt ohne forge zu fragen fehler problem",
        body: [
          {
            head: ["Meldung", "Was hilft"],
            rows: [
              ["**Antwortet nicht**", "Klicke auf **Neu prüfen**. Bleibt es dabei, prüfe den Pfad im Feld **Programm** oder leere das Feld."],
              ["**Installation fehlgeschlagen**", "Die Karte zeigt darunter die letzten Zeilen des Installationsprogramms mit dem Grund."],
              ["Codex ist in den Einstellungen ausgeschaltet", "Schalte Codex unter **Einstellungen > Anbieter** ein."],
              ["Codex hat einen Befehl ausgeführt, ohne nachzufragen", "Meist ist in Codex eine Regel gespeichert, die den Befehl erlaubt. Die Sperrliste von FORGE hat den Schritt trotzdem geprüft."],
              ["FORGE hat den Durchlauf gestoppt, weil Codex nicht gefragt hat", "Freigaben und Sperrliste greifen in dieser Session nicht verlässlich, vermutlich seit einem Update von Codex. Schickst du eine weitere Nachricht, arbeitet Codex trotzdem weiter."],
            ],
          },
        ],
      },
      en: {
        title: "Fix problems",
        keywords: "codex does not work codex broken not responding file not found run stopped without asking forge error problem",
        body: [
          {
            head: ["Message", "What helps"],
            rows: [
              ["**Not responding**", "Click **Check again**. If it stays, check the path in the field **Program** or clear the field."],
              ["**Installation failed**", "Below it the card shows the last lines of the installer with the reason."],
              ["Codex is switched off in the settings", "Switch Codex on under **Settings > Providers**."],
              ["Codex ran a command without asking", "Usually a rule stored in Codex allows the command. The blocklist of FORGE checked the step anyway."],
              ["FORGE stopped the run because Codex did not ask", "Approvals and blocklist do not work reliably in this session, probably since an update of Codex. If you send another message, Codex goes on anyway."],
            ],
          },
        ],
      },
    },
  ],
});
