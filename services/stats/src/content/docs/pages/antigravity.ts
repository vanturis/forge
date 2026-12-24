import { definePage } from "../types";

export default definePage({
  de: {
    title: "Antigravity",
    lead: "Antigravity von Google installieren, mit deinem Google-Konto anmelden und in FORGE nutzen.",
    keywords: "google gemini agy google ai pro nano banana",
  },
  en: {
    title: "Antigravity",
    lead: "Install Antigravity from Google, sign in with your Google account and use it in FORGE.",
    keywords: "google gemini agy google ai pro nano banana",
  },
  sections: [
    {
      id: "set-up",
      de: {
        title: "Einrichten und anmelden",
        keywords: "antigravity installieren gemini einrichten google anmelden login einschalten aktivieren agy installation fehlgeschlagen anmeldung fehlgeschlagen authentication required",
        body: [
          "Du brauchst ein Google-Konto. Einen API-Schlüssel brauchst du nicht.",
          {
            steps: [
              "Öffne **Einstellungen > Anbieter** und suche die Karte **Antigravity**.",
              "Klicke auf **Installieren**. FORGE lädt das offizielle Installationsprogramm von Google.",
              "Klicke auf **Anmelden** und melde dich im Browser mit deinem Google-Konto an.",
              "Antigravity ist jetzt eingeschaltet. Mit dem Schalter auf der Karte schaltest du es aus und wieder ein.",
            ],
          },
          { warn: "Eingeschaltet gehen Inhalte deiner Projekte an Google, sobald Antigravity eine Session führt oder von einer beauftragt wird." },
        ],
      },
      en: {
        title: "Set up and sign in",
        keywords: "install antigravity set up gemini sign in to google login switch on enable agy installation failed sign-in failed authentication required",
        body: [
          "You need a Google account. You do not need an API key.",
          {
            steps: [
              "Open **Settings > Providers** and find the card **Antigravity**.",
              "Click **Install**. FORGE downloads the official installer from Google.",
              "Click **Sign in** and sign in with your Google account in the browser.",
              "Antigravity is switched on now. The switch on the card turns it off and on again.",
            ],
          },
          { warn: "Once switched on, contents of your projects go to Google as soon as Antigravity leads a session or gets a job from one." },
        ],
      },
    },
    {
      id: "use",
      de: {
        title: "Mit Antigravity arbeiten",
        keywords: "gemini nutzen antigravity session starten antigravity führt beauftragen bild mit gemini mach das mit antigravity",
        body: [
          {
            list: [
              "**Eine Session führen lassen:** Wähle Antigravity im Modellmenü des Eingabefelds. Für alle neuen Sessions stellst du **Führt neue Sessions** unter **Einstellungen > Anbieter** auf Antigravity.",
              "**Eine Aufgabe oder ein Bild abgeben:** Nenne Antigravity oder Gemini in deiner Nachricht. Siehe [Arbeit weitergeben](delegation).",
            ],
          },
          "Antigravity liest die `AGENTS.md` des Projekts. Hat ein Projekt nur eine `CLAUDE.md`, gibt FORGE sie Antigravity mit. Siehe [Regeln](rules).",
        ],
      },
      en: {
        title: "Work with Antigravity",
        keywords: "use gemini start antigravity session antigravity leads give a job image with gemini do this with antigravity",
        body: [
          {
            list: [
              "**Let it lead a session:** choose Antigravity in the model menu of the input field. For all new sessions set **Leads new sessions** under **Settings > Providers** to Antigravity.",
              "**Hand it a task or an image:** name Antigravity or Gemini in your message. See [Hand over work](delegation).",
            ],
          },
          "Antigravity reads the `AGENTS.md` of the project. If a project only has a `CLAUDE.md`, FORGE passes it to Antigravity. See [Rules](rules).",
        ],
      },
    },
    {
      id: "settings",
      de: {
        title: "Modell, Aufwand und Programmpfad",
        keywords: "gemini modell ändern antigravity modell wählen denkaufwand effort pfad agy.exe programm standardmodell",
        body: [
          "Klappe die Karte unter **Einstellungen > Anbieter** mit dem Pfeil auf.",
          {
            head: ["Einstellung", "Wirkung"],
            rows: [
              ["**Modell**", "Für Sessions, die Antigravity führt, und für Aufträge, bei denen du kein Modell nennst. **Wahl des Anbieters** überlässt es Antigravity."],
              ["**Aufwand**", "Wie gründlich das Modell nachdenkt. Welche Stufen es gibt, hängt vom Modell ab."],
              ["**Programm**", "Leer lassen, dann findet FORGE Antigravity selbst. Sonst der Pfad zum Programm `agy`."],
            ],
          },
        ],
      },
      en: {
        title: "Model, effort and program path",
        keywords: "change gemini model choose antigravity model thinking effort path agy.exe program default model",
        body: [
          "Open the card under **Settings > Providers** with the arrow.",
          {
            head: ["Setting", "Effect"],
            rows: [
              ["**Model**", "For sessions Antigravity leads, and for jobs where you name no model. **The provider's choice** leaves it to Antigravity."],
              ["**Effort**", "How thoroughly the model thinks. Which levels there are depends on the model."],
              ["**Program**", "Leave empty and FORGE finds Antigravity. Otherwise the path to the program `agy`."],
            ],
          },
        ],
      },
    },
    {
      id: "account",
      de: {
        title: "Abmelden und Konto wechseln",
        keywords: "antigravity logout google konto wechseln anderes konto ausloggen",
        body: [
          {
            steps: [
              "Klappe die Karte **Antigravity** unter **Einstellungen > Anbieter** auf.",
              "Klicke in der Zeile **Konto** auf **Abmelden**.",
              "Klicke auf **Anmelden** und melde dich mit dem anderen Konto an.",
            ],
          },
          "**Neu prüfen** in derselben Zeile fragt Antigravity noch einmal nach Anmeldung und Version.",
        ],
      },
      en: {
        title: "Sign out and switch account",
        keywords: "antigravity logout switch google account other account log out",
        body: [
          {
            steps: [
              "Open the card **Antigravity** under **Settings > Providers**.",
              "Click **Sign out** in the row **Account**.",
              "Click **Sign in** and sign in with the other account.",
            ],
          },
          "**Check again** in the same row asks Antigravity once more for sign-in and version.",
        ],
      },
    },
    {
      id: "limits",
      de: {
        title: "Besonderheiten und Grenzen",
        keywords: "einschränkungen was geht nicht fast mode hintergrundbefehle verzweigen zurückspulen ohne git mcp anmeldung sse abo name fehlt",
        body: [
          {
            list: [
              "**Limits:** Antigravity zählt auf die Limits deines Google-Kontos. Den Namen des Abos meldet das Programm nicht.",
              "**API-Schlüssel:** FORGE startet Antigravity ohne `GEMINI_API_KEY` und `GOOGLE_API_KEY`, damit dein Konto gilt.",
              "**Fast Mode** und ein eigener Aufwand für Subagenten fehlen.",
              "**Hintergrundbefehle** meldet Antigravity nicht an FORGE.",
              "**Verzweigen** ab einer früheren Nachricht geht, Antigravity bekommt den Verlauf davor dann als Text.",
              "**Zurückspulen:** Dateien setzt FORGE nur in Projekten mit Git zurück.",
              "**MCP-Server** mit Anmeldung im Browser und mit SSE gehen nicht. Token und Header trägst du unter [Erweiterungen](extensions) ein.",
            ],
          },
        ],
      },
      en: {
        title: "Special cases and limits",
        keywords: "restrictions what does not work fast mode background commands fork rewind without git mcp sign-in sse plan name missing",
        body: [
          {
            list: [
              "**Limits:** Antigravity counts towards the limits of your Google account. The program does not report the name of the plan.",
              "**API key:** FORGE starts Antigravity without `GEMINI_API_KEY` and `GOOGLE_API_KEY` so that your account applies.",
              "**Fast Mode** and a separate effort for subagents are missing.",
              "**Background commands** are not reported to FORGE by Antigravity.",
              "**Forking** from an earlier message works, Antigravity then gets the history before it as text.",
              "**Rewind:** FORGE only rewinds files in projects with Git.",
              "**MCP servers** with a sign-in in the browser or with SSE do not work. You enter tokens and headers under [Extensions](extensions).",
            ],
          },
        ],
      },
    },
    {
      id: "problems",
      de: {
        title: "Fehler beheben",
        keywords: "antigravity geht nicht gemini funktioniert nicht no capacity available überlastet dienst überlastet antwortet nicht keine antwort 503 abgebrochen",
        body: [
          {
            head: ["Meldung", "Was hilft"],
            rows: [
              ["**Antwortet nicht**", "Klicke auf **Neu prüfen**. Bleibt es dabei, prüfe den Pfad im Feld **Programm** oder leere das Feld."],
              ["Dienst überlastet, neuer Versuch", "Google hat für das Modell gerade keine Kapazität. Antigravity versucht es selbst noch einmal. Sonst hilft ein anderes Modell oder ein späterer Versuch."],
              ["Seit einigen Minuten kam nichts mehr, abgebrochen", "Starte den Auftrag noch einmal, am besten mit einem anderen Modell."],
              ["**Installation fehlgeschlagen**", "Die Karte zeigt darunter die letzten Zeilen des Installationsprogramms mit dem Grund."],
            ],
          },
        ],
      },
      en: {
        title: "Fix problems",
        keywords: "antigravity does not work gemini broken no capacity available overloaded service overloaded not responding no answer 503 aborted",
        body: [
          {
            head: ["Message", "What helps"],
            rows: [
              ["**Not responding**", "Click **Check again**. If it stays, check the path in the field **Program** or clear the field."],
              ["Service overloaded, trying again", "Google has no capacity for the model right now. Antigravity tries again by itself. Otherwise another model or a later try helps."],
              ["Nothing came for some minutes, aborted", "Start the job again, best with another model."],
              ["**Installation failed**", "Below it the card shows the last lines of the installer with the reason."],
            ],
          },
        ],
      },
    },
  ],
});
