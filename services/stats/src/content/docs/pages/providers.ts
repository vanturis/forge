import { definePage } from "../types";

export default definePage({
  de: {
    title: "Anbieter",
    lead: "Claude Code, Codex und Antigravity einrichten und festlegen, wer neue Sessions führt.",
    keywords: "ki ai provider programm konto claude codex chatgpt openai gemini google antigravity anthropic welche ki",
  },
  en: {
    title: "Providers",
    lead: "Set up Claude Code, Codex and Antigravity and decide who leads new sessions.",
    keywords: "ai provider program account claude codex chatgpt openai gemini google antigravity anthropic which ai",
  },
  sections: [
    {
      id: "overview",
      de: {
        title: "Die drei Anbieter",
        keywords: "welche ki welches programm konto abo brauche ich api key api-schlüssel unterstützt gemini gpt opus",
        body: [
          "Ein Anbieter ist das Programm, das eine Session führt. Einer reicht. Jeder läuft mit deinem eigenen Konto, FORGE liest keine Zugangsdaten und braucht keinen API-Schlüssel.",
          {
            head: ["Anbieter", "Hersteller", "Konto"],
            rows: [
              ["[Claude Code](claude-code)", "Anthropic", "Claude-Abo mit Zugang zu Claude Code"],
              ["[Codex](codex)", "OpenAI", "ChatGPT-Konto"],
              ["[Antigravity](antigravity)", "Google", "Google-Konto"],
            ],
          },
          { shot: "providers", caption: "Einstellungen > Anbieter: Anmeldung, Version und Limits aller Anbieter." },
        ],
      },
      en: {
        title: "The three providers",
        keywords: "which ai which program account subscription do i need api key supported gemini gpt opus",
        body: [
          "A provider is the program that leads a session. One is enough. Each runs with your own account, FORGE reads no credentials and needs no API key.",
          {
            head: ["Provider", "Vendor", "Account"],
            rows: [
              ["[Claude Code](claude-code)", "Anthropic", "Claude subscription with access to Claude Code"],
              ["[Codex](codex)", "OpenAI", "ChatGPT account"],
              ["[Antigravity](antigravity)", "Google", "Google account"],
            ],
          },
          { shot: "providers", caption: "Settings > Providers: sign-in, version and limits of all providers." },
        ],
      },
    },
    {
      id: "set-up",
      de: {
        title: "Anbieter einrichten",
        keywords: "installieren anmelden einschalten ausschalten deaktivieren claude code ausschalten nur codex nutzen aktivieren hinzufügen login codex einrichten gemini einrichten chatgpt verbinden konto verbinden ist nicht eingeschaltet nicht installiert bei codex ist niemand angemeldet",
        body: [
          {
            steps: [
              "Öffne **Einstellungen > Anbieter**. Jeder Anbieter hat dort eine Karte.",
              "Klicke auf **Installieren**, falls das Programm fehlt. FORGE lädt das offizielle Installationsprogramm des Herstellers.",
              "Klicke auf **Anmelden**. Die Anmeldeseite öffnet sich im Browser. Kommt sie nicht, klicke auf **Seite öffnen**.",
              "Nach der Anmeldung ist der Anbieter eingeschaltet. Mit dem Schalter auf der Karte schaltest du ihn aus und wieder ein.",
            ],
          },
          { warn: "Eingeschaltet gehen Inhalte deiner Projekte an den Hersteller, sobald der Anbieter eine Session führt oder von einer beauftragt wird." },
          "Alle drei lassen sich ausschalten, auch Claude Code. Ein ausgeschalteter Anbieter führt keine Sessions und bekommt keine Aufträge, die Anmeldung bleibt. Einer muss immer eingeschaltet sein.",
          "Der Pfeil auf der Karte öffnet weitere Einstellungen: Konto, Modell, Aufwand und den Pfad des Programms.",
        ],
      },
      en: {
        title: "Set up a provider",
        keywords: "install sign in switch on switch off disable turn off claude code only use codex enable activate add login set up codex set up gemini connect chatgpt connect account is not switched on not installed nobody is signed in at codex",
        body: [
          {
            steps: [
              "Open **Settings > Providers**. Every provider has a card there.",
              "Click **Install** if the program is missing. FORGE downloads the official installer of the vendor.",
              "Click **Sign in**. The sign-in page opens in the browser. If it does not, click **Open page**.",
              "After the sign-in the provider is switched on. The switch on the card turns it off and on again.",
            ],
          },
          { warn: "Once switched on, contents of your projects go to the vendor as soon as the provider leads a session or gets a job from one." },
          "You can switch off all three, Claude Code too. A provider that is off leads no sessions and gets no jobs, the sign-in stays. One always has to be switched on.",
          "The arrow on the card opens more settings: account, model, effort and the path of the program.",
        ],
      },
    },
    {
      id: "new-sessions",
      de: {
        title: "Wer neue Sessions führt",
        keywords: "standard anbieter standardanbieter ändern default immer codex nutzen statt claude wechseln anbieter wählen voreinstellung",
        body: [
          "Unter **Einstellungen > Anbieter** legt **Führt neue Sessions** fest, welches Programm deine Nachrichten bekommt. Der Standard ist Claude Code. Zur Wahl stehen alle eingeschalteten Anbieter.",
          "Schaltest du einen Anbieter ein, während Claude Code nicht installiert oder nicht angemeldet ist, führt er ab dann die neuen Sessions.",
          "Für eine einzelne Session wechselst du den Anbieter im Modellmenü des Eingabefelds, auch wenn sie schon begonnen hat. Siehe [Modelle](models).",
        ],
      },
      en: {
        title: "Who leads new sessions",
        keywords: "default provider change default always use codex instead of claude switch choose provider preset",
        body: [
          "Under **Settings > Providers**, **Leads new sessions** decides which program gets your messages. The default is Claude Code. You can choose every provider that is switched on.",
          "If you switch on a provider while Claude Code is not installed or not signed in, that provider leads new sessions from then on.",
          "For a single session you change the provider in the model menu of the input field, also after it has started. See [Models](models).",
        ],
      },
    },
    {
      id: "small-tasks",
      de: {
        title: "Wer kurze Texte schreibt",
        keywords: "commit nachricht titel zusammenfassung vorschläge kleine aufgaben hilfsaufgaben schreibt kurze texte wer schreibt commit messages haiku",
        body: [
          "FORGE lässt Commit-Nachrichten, Titel, Zusammenfassungen und Vorschläge von einem Anbieter schreiben. Wer das macht, legst du unter **Einstellungen > Anbieter** mit **Schreibt kurze Texte** fest.",
          "**Automatisch** heißt: Claude Code, sonst wer angemeldet ist. Ist der gewählte Anbieter abgemeldet, springt der nächste ein.",
          "Diese Aufgaben zählen auf die Limits des Anbieters, der sie erledigt.",
        ],
      },
      en: {
        title: "Who writes short texts",
        keywords: "commit message title summary suggestions small tasks helper tasks writes short texts who writes commit messages haiku",
        body: [
          "FORGE has a provider write commit messages, titles, summaries and suggestions. You decide which one with **Writes short texts** under **Settings > Providers**.",
          "**Automatic** means: Claude Code, otherwise whoever is signed in. If the chosen provider is signed out, the next one steps in.",
          "These tasks count towards the limits of the provider that does them.",
        ],
      },
    },
    {
      id: "comparison",
      de: {
        title: "Was jeder Anbieter in FORGE kann",
        keywords: "forge bedienen lassen ki steuert forge einstellungen per chat ändern vergleich unterschied unterschiede claude vs codex vs antigravity tabelle funktionen fast mode hintergrundbefehle verzweigen",
        body: [
          "Freigaben, Sperrliste, Planmodus, Rückfragen, parallele Agenten, Projektwissen, Vorschau, Dev-Tools und Slash-Befehle gibt es bei allen dreien. Auch FORGE selbst bedienen alle gleich: Bitte die KI im Chat, eine Einstellung zu ändern, eine Vorlage anzulegen oder in einem anderen Projekt eine Session zu starten. Löschen und alles, was Rechte lockert, bestätigst du immer selbst.",
          "Unterschiede gibt es hier, weil die Programme es nicht alle können:",
          {
            head: ["Funktion", "Claude Code", "Codex", "Antigravity"],
            rows: [
              ["Nachrichten schicken, während die KI arbeitet", "ja", "ja", "ja"],
              ["Fast Mode", "ja", "ja", "nein"],
              ["Aufwand der Subagenten einstellen", "ja", "ja", "nein"],
              ["Hintergrundbefehle sehen und beenden", "ja", "ja", "nein"],
              ["Ab einer Nachricht verzweigen", "ja", "ja", "über den Verlauf als Text"],
              ["Dateien zurückspulen", "ja", "nur mit Git", "nur mit Git"],
              ["Bei MCP-Servern anmelden", "ja", "ja", "nein"],
              ["Plugins", "Marketplaces", "Suche im Katalog", "GitHub, Adresse oder Ordner"],
              ["Remote-Steuerung am Handy", "Claude-App", "ChatGPT-App", "Antigravity-App"],
            ],
          },
          "Was FORGE auf deinem Rechner mit jedem Programm kann, steht auch unter **Einstellungen > Diagnose**.",
          { note: "Trägt ein Projekt das Tag `no-network` oder `project-files-only`, gibt FORGE aus seinen Sessions keine Arbeit an andere Anbieter ab." },
        ],
      },
      en: {
        title: "What each provider can do in FORGE",
        keywords: "ai operates forge change settings from chat comparison difference differences claude vs codex vs antigravity table features fast mode background commands fork",
        body: [
          "Approvals, blocklist, plan mode, questions, parallel agents, project knowledge, preview, dev tools and slash commands work with all three. They also operate FORGE itself in the same way: ask the AI in the chat to change a setting, create a template or start a session in another project. Deleting and whatever loosens permissions is always confirmed by you.",
          "They differ here, because not every program can do it:",
          {
            head: ["Feature", "Claude Code", "Codex", "Antigravity"],
            rows: [
              ["Send messages while the AI works", "yes", "yes", "yes"],
              ["Fast Mode", "yes", "yes", "no"],
              ["Set the effort of subagents", "yes", "yes", "no"],
              ["See and stop background commands", "yes", "yes", "no"],
              ["Fork from a message", "yes", "yes", "with the history as text"],
              ["Rewind files", "yes", "only with Git", "only with Git"],
              ["Sign in to MCP servers", "yes", "yes", "no"],
              ["Plugins", "marketplaces", "catalog search", "GitHub, address or folder"],
              ["Remote control on the phone", "Claude app", "ChatGPT app", "Antigravity app"],
            ],
          },
          "What FORGE can do with each program on your computer is also listed under **Settings > Diagnostics**.",
          { note: "If a project has the tag `no-network` or `project-files-only`, FORGE hands no work from its sessions to other providers." },
        ],
      },
    },
    {
      id: "updates",
      de: {
        title: "Updates der Programme",
        keywords: "ki programme werden aktualisiert update beim start hängt dauert lange update fehlgeschlagen ohne update weiter erneut versuchen neue version claude codex antigravity",
        body: [
          "Beim Start bringt FORGE Claude Code, Codex und Antigravity auf den neuesten Stand, soweit sie installiert sind. Das Fenster zeigt für jedes Programm den Stand. Danach öffnet sich FORGE von selbst.",
          {
            list: [
              "Dauert es länger als eine Minute, kannst du **Ohne Update weiter** wählen. Das Update läuft dann im Hintergrund zu Ende.",
              "Schlägt ein Update fehl, wählst du **Erneut versuchen** oder **Ohne Update weiter**.",
              "**Nicht geprüft** heißt: Es kam keine Antwort. Die installierte Version bleibt.",
            ],
          },
          "Schlägt das Update immer wieder fehl, zeigt der Pfad des Programms vielleicht auf eine Fassung, die ein Paketmanager installiert hat. Leere dann das Feld mit dem Pfad auf der Karte des Anbieters.",
        ],
      },
      en: {
        title: "Updates of the programs",
        keywords: "updating the ai programs update at startup stuck takes long update failed go on without update try again new version claude codex antigravity",
        body: [
          "At startup FORGE brings Claude Code, Codex and Antigravity up to date, as far as they are installed. The window shows the state of each program. FORGE then opens by itself.",
          {
            list: [
              "If it takes longer than a minute, you can choose **Go on without update**. The update then finishes in the background.",
              "If an update fails, choose **Try again** or **Go on without update**.",
              "**Not checked** means: there was no answer. The installed version stays.",
            ],
          },
          "If the update keeps failing, the program's path may point to a copy installed by a package manager. In that case clear the path field on the card of the provider.",
        ],
      },
    },
  ],
});
