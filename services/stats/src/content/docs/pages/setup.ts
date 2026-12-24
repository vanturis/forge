import { definePage } from "../types";

export default definePage({
  de: {
    title: "Einrichtungsassistent",
    lead: "Beim ersten Start führt dich FORGE in sechs Schritten durch Anbieter, GitHub, Ordner und Design.",
    keywords: "einrichten erster start assistent wizard onboarding konfigurieren einstellen setup",
  },
  en: {
    title: "Setup assistant",
    lead: "On the first start FORGE takes you through providers, GitHub, folders and design in six steps.",
    keywords: "set up first start assistant wizard onboarding configure",
  },
  sections: [
    {
      id: "steps",
      de: {
        title: "Die sechs Schritte",
        keywords: "ablauf reihenfolge schritt 1 von 6 willkommen anbieter grundlagen los geht's",
        body: [
          {
            head: ["Schritt", "Was du einstellst"],
            rows: [
              ["**Willkommen**", "Die Sprache: Deutsch oder Englisch."],
              ["**Anbieter**", "Womit du arbeiten willst. [Einer reicht](setup#provider)."],
              ["**GitHub**", "[Anmeldung und Synchronisierung](setup#github). Optional."],
              ["**Grundlagen**", "[Ordner, Rechteprofil, Modell, Denkaufwand und dein Git-Name](setup#basics)."],
              ["**Design**", "Das [Farbschema](design), unter Windows 11 auch die Transparenz."],
              ["**Los geht's**", "Zeigt, was eingerichtet ist, und legt dein [erstes Projekt](first-session) an."],
            ],
          },
          "Mit **Weiter** speicherst du einen Schritt, mit **Zurück** oder einem Klick auf einen erledigten Schritt gehst du zurück. **Überspringen** beendet den Assistenten. Alles lässt sich später in den Einstellungen ändern.",
        ],
      },
      en: {
        title: "The six steps",
        keywords: "order step 1 of 6 welcome providers basics let's go",
        body: [
          {
            head: ["Step", "What you set"],
            rows: [
              ["**Welcome**", "The language: English or German."],
              ["**Providers**", "What you want to work with. [One is enough](setup#provider)."],
              ["**GitHub**", "[Sign-in and sync](setup#github). Optional."],
              ["**Basics**", "[Folder, permission profile, model, effort and your Git name](setup#basics)."],
              ["**Design**", "The [color scheme](design), on Windows 11 also the transparency."],
              ["**Let's go**", "Shows what is set up and creates your [first project](first-session)."],
            ],
          },
          "**Next** saves a step. **Back** or a click on a finished step takes you back. **Skip** ends the assistant. You can change everything later in the settings.",
        ],
      },
    },
    {
      id: "provider",
      de: {
        title: "Anbieter anmelden",
        keywords: "claude anmelden login codex chatgpt antigravity google konto claude code installieren nicht angemeldet cli nicht gefunden anmeldung im browser",
        body: [
          "Du brauchst einen Anbieter. Weitere kannst du gleich mit einrichten oder später hinzufügen.",
          {
            head: ["Anbieter", "Konto", "Anleitung"],
            rows: [
              ["Claude Code", "Claude-Abo mit Zugang zu Claude Code", "[Claude Code](claude-code)"],
              ["Codex", "ChatGPT", "[Codex](codex)"],
              ["Antigravity", "Google", "[Antigravity](antigravity)"],
            ],
          },
          "Klicke beim Anbieter deiner Wahl auf **Installieren**, falls das Programm fehlt, und dann auf **Anmelden**. Danach ist er eingeschaltet. Wer auf diesem Rechner schon angemeldet ist, ist es von Anfang an, der Schalter daneben schaltet ihn aus. Steht oben **Alles bereit**, ist mindestens ein Anbieter angemeldet.",
        ],
      },
      en: {
        title: "Sign in to a provider",
        keywords: "claude sign in login codex chatgpt antigravity google account install claude code not logged in cli not found browser",
        body: [
          "You need one provider. You can set up others right away or add them later.",
          {
            head: ["Provider", "Account", "Guide"],
            rows: [
              ["Claude Code", "Claude subscription with access to Claude Code", "[Claude Code](claude-code)"],
              ["Codex", "ChatGPT", "[Codex](codex)"],
              ["Antigravity", "Google", "[Antigravity](antigravity)"],
            ],
          },
          "With the provider of your choice click **Install** if the program is missing, then **Sign in**. After that it is switched on. A provider already signed in on this computer is on from the start, the switch next to it turns it off. When it says **All set** at the top, at least one provider is signed in.",
        ],
      },
    },
    {
      id: "github",
      de: {
        title: "GitHub und Synchronisierung",
        keywords: "github anmelden verbinden sync passwort sync-passwort zweiter pc daten übernehmen daten über github synchronisieren optional",
        body: [
          "Die Anmeldung bei GitHub brauchst du für private Repositories, Pull Requests und die Synchronisierung. Du kannst sie weglassen und später unter **Einstellungen > GitHub** nachholen.",
          "Mit **Daten über GitHub synchronisieren** hat FORGE auf deinen anderen Rechnern dieselben Projekte und Einstellungen. Alles liegt verschlüsselt in einem privaten Repository in deinem Konto.",
          {
            list: [
              "**Erster Rechner:** Du legst ein Sync-Passwort fest. FORGE kann es nicht wiederherstellen, bewahre es also gut auf.",
              "**Weiterer Rechner:** FORGE findet die vorhandenen Daten und schlägt die Synchronisierung vor. Gib das Sync-Passwort vom ersten Rechner ein.",
            ],
          },
          "Was genau abgeglichen wird, steht unter [Synchronisierung](sync).",
        ],
      },
      en: {
        title: "GitHub and sync",
        keywords: "github sign in connect sync password second pc take over data sync data through github optional",
        body: [
          "You need the GitHub sign-in for private repositories, pull requests and sync. You can leave it out and do it later under **Settings > GitHub**.",
          "With **Sync data through GitHub** FORGE has the same projects and settings on your other computers. Everything is stored encrypted in a private repository in your account.",
          {
            list: [
              "**First computer:** you choose a sync password. FORGE cannot recover it, so keep it safe.",
              "**Another computer:** FORGE finds the existing data and suggests sync. Enter the sync password of the first computer.",
            ],
          },
          "What exactly is synced is described under [Sync](sync).",
        ],
      },
    },
    {
      id: "basics",
      de: {
        title: "Ordner und Standards",
        keywords: "projektordner standardordner profil modell denkaufwand effort git name e-mail autor commits author identity unknown please tell me who you are",
        body: [
          {
            head: ["Feld", "Bedeutung"],
            rows: [
              ["**Ordner für neue Projekte**", "Hier legt FORGE neue und geklonte Projekte an."],
              ["**Führt neue Sessions**", "Wer neue Sessions führt. Erscheint, wenn mehrere [Anbieter](providers) eingeschaltet sind."],
              ["**Profil**", "Wann die KI dich fragt. Voreingestellt ist Autonomous, also keine Nachfragen. Siehe [Rechteprofile](permissions)."],
              ["**Modell**", "Womit eine neue Session startet. Siehe [Modelle](models)."],
              ["**Denkaufwand**", "Wie gründlich die KI nachdenkt."],
              ["**Git-Name** und **Git-E-Mail**", "Stehen als Autor in deinen Commits, auch in denen der KI."],
            ],
          },
          "Die Werte gelten für neue Projekte und Sessions. Einzelne Projekte können eigene haben.",
          { warn: "Mit dem Profil Autonomous laufen Befehle und Dateiänderungen ohne Nachfrage mit deinen Benutzerrechten. Die [Sperrliste](blocklist) gilt trotzdem. Willst du gefragt werden, wähle Safe oder Balanced." },
        ],
      },
      en: {
        title: "Folder and defaults",
        keywords: "project folder default folder profile model effort git name email author commits identity unknown please tell me who you are",
        body: [
          {
            head: ["Field", "Meaning"],
            rows: [
              ["**Folder for new projects**", "FORGE creates new and cloned projects here."],
              ["**Leads new sessions**", "Who leads new sessions. Appears when several [providers](providers) are switched on."],
              ["**Profile**", "When the AI asks you. The default is Autonomous, which means no questions. See [Permission profiles](permissions)."],
              ["**Model**", "What a new session starts with. See [Models](models)."],
              ["**Effort**", "How thoroughly the AI thinks."],
              ["**Git name** and **Git email**", "Appear as the author of your commits, including those of the AI."],
            ],
          },
          "The values apply to new projects and sessions. Individual projects can have their own.",
          { warn: "With the Autonomous profile, commands and file changes run without asking, with your user permissions. The [blocklist](blocklist) still applies. If you want to be asked, choose Safe or Balanced." },
        ],
      },
    },
    {
      id: "reopen",
      de: {
        title: "Assistenten noch einmal öffnen",
        keywords: "erneut wieder starten zurücksetzen nochmal einrichtung übersprungen überspringen neu einrichten",
        body: [
          {
            steps: [
              "Drück [[Strg+K]].",
              "Tipp „Einrichtung“ und wähle **Einrichtungsassistent öffnen**.",
            ],
          },
          "Unter macOS steht er auch im Menü **Hilfe**. Der Assistent zeigt deine aktuellen Werte, er setzt nichts zurück.",
        ],
      },
      en: {
        title: "Open the assistant again",
        keywords: "again restart reset redo setup skipped",
        body: [
          {
            steps: [
              "Press [[Ctrl+K]].",
              "Type \"setup\" and choose **Open setup assistant**.",
            ],
          },
          "On macOS it is also in the **Help** menu. The assistant shows your current values, it resets nothing.",
        ],
      },
    },
    {
      id: "usage-statistics",
      de: {
        title: "Frage zur Nutzungsstatistik",
        keywords: "telemetrie tracking anonym ausschalten datenschutz statistik dialog",
        body: [
          "Nach der Einrichtung weist FORGE einmal auf die anonyme Nutzungsstatistik hin. Sie ist standardmäßig an. Du wählst **Ausschalten** oder **Eingeschaltet lassen**.",
          "Ändern kannst du das jederzeit unter **Einstellungen > Über FORGE**. Was gesendet wird, steht unter [Datenschutz](privacy).",
        ],
      },
      en: {
        title: "Question about usage statistics",
        keywords: "telemetry tracking anonymous turn off privacy statistics dialog",
        body: [
          "After the setup FORGE points out the anonymous usage statistics once. They are on by default. You choose **Turn off** or **Keep on**.",
          "You can change this at any time under **Settings > About FORGE**. What is sent is described under [Privacy](privacy).",
        ],
      },
    },
  ],
});
