import { definePage } from "../types";

export default definePage({
  de: {
    title: "Nutzung und Limits",
    lead: "Sehen, wie viel von deinem Abo verbraucht ist, wie lange es noch reicht und was FORGE am Limit tut.",
    keywords: "verbrauch kontingent abo tokens kosten 5 stunden wochenlimit limit erreicht usage",
  },
  en: {
    title: "Usage and limits",
    lead: "See how much of your plan is used, how long it lasts and what FORGE does at the limit.",
    keywords: "consumption quota plan subscription tokens cost 5 hours weekly limit limit reached",
  },
  sections: [
    {
      id: "card",
      de: {
        title: "Abo und Limits ansehen",
        keywords: "wie viel habe ich noch übrig nutzungskarte seitenleiste unten links prozent reset wann zurückgesetzt 5 stunden woche anbieter wechseln karte aktualisieren",
        body: [
          "Unten in der Seitenleiste zeigt eine Karte dein Abo und die genutzten Limits. Bei Claude sind das meist die Fenster für 5 Stunden und die Woche. Ab 80 % wechselt die Farbe zur Warnung, ab 95 % zu Rot.",
          {
            list: [
              "Hast du mehrere Anbieter eingeschaltet, wechselt ein Klick auf das Logo zum nächsten.",
              "Ein Klick auf die Karte öffnet das Menü mit **Nutzung aktualisieren** und **Prognose ansehen**.",
              "Alle Fenster aller Anbieter stehen unter **Einstellungen > Nutzung**, mit der Zeit des nächsten Resets.",
            ],
          },
          { note: "Die Werte gelten für dein ganzes Konto, also auch für das, was du im Terminal oder auf den Seiten der Anbieter verbrauchst." },
        ],
      },
      en: {
        title: "See plan and limits",
        keywords: "how much do i have left usage card sidebar bottom left percent reset when does it reset 5 hours week switch provider card refresh",
        body: [
          "At the bottom of the sidebar a card shows your plan and the limits used. With Claude these are usually the windows for 5 hours and the week. From 80% the color turns to a warning, from 95% to red.",
          {
            list: [
              "If several providers are switched on, a click on the logo goes to the next one.",
              "A click on the card opens the menu with **Refresh usage** and **View forecast**.",
              "All windows of all providers are under **Settings > Usage**, with the time of the next reset.",
            ],
          },
          { note: "The values are for your whole account, so they include what you use in the terminal or on the sites of the providers." },
        ],
      },
    },
    {
      id: "forecast",
      de: {
        title: "Prognose",
        keywords: "wie lange reicht das limit vorhersage hochrechnung limit gegen uhrzeit reicht bis zum reset keine prognose zu wenig messwerte tempo",
        body: [
          "Unter **Einstellungen > Nutzung** steht bei jedem Limit, ob es bei deinem Tempo bis zum Reset reicht oder gegen wann es erreicht ist. FORGE misst alle fünf Minuten, solange es offen ist. Neuere Messwerte zählen mehr.",
          "**Keine Prognose** heißt: Es gibt noch zu wenig Messwerte, oder der Verbrauch steigt nicht. FORGE braucht mindestens drei Messwerte. Beim 5-Stunden-Limit müssen sie zehn Minuten umfassen, beim Wochenlimit zwei Stunden.",
        ],
      },
      en: {
        title: "Forecast",
        keywords: "how long does the limit last prediction projection limit around time lasts until the reset no forecast too few samples pace",
        body: [
          "Under **Settings > Usage** every limit says whether it lasts until the reset at your pace, or around when it is reached. FORGE measures every five minutes while it is open. Newer readings weigh more.",
          "**No forecast** means: there are too few readings yet, or the usage does not rise. FORGE needs at least three readings. For the 5-hour limit they have to span ten minutes, for the weekly limit two hours.",
        ],
      },
    },
    {
      id: "warnings",
      de: {
        title: "Warnungen vor dem Limit",
        keywords: "limit fast erreicht hinweis nervt ausschalten warnung abschalten vor dem nutzungslimit warnen ki prüft limit",
        body: [
          "FORGE zeigt **Limit fast erreicht** im Eingabefeld und warnt vor dem Start eines Agenten, wenn ein Limit bei deinem Tempo vor dem Reset voll ist. Die KI bekommt außerdem den Hinweis, das Limit vor großem Aufwand zu prüfen.",
          "Ein- und ausschalten: **Einstellungen > Nutzung**, Abschnitt **Am Limit**, Schalter **Vor dem Nutzungslimit warnen**. Bei neuen Installationen ist er aus, dann zeigt FORGE nur ein erreichtes Limit.",
        ],
      },
      en: {
        title: "Warnings before the limit",
        keywords: "limit almost reached notice annoying switch off turn off warning warn before the usage limit ai checks limit",
        body: [
          "FORGE shows **Limit almost reached** in the input field and warns before an agent starts if a limit runs full before the reset at your pace. The AI also gets the hint to check the limit before big efforts.",
          "To switch it on or off: **Settings > Usage**, section **At the limit**, switch **Warn before the usage limit**. On new installations it is off, then FORGE only shows a reached limit.",
        ],
      },
    },
    {
      id: "auto-continue",
      de: {
        title: "Nach dem Limit automatisch weitermachen",
        keywords: "nutzungslimit erreicht was nun limit erreicht session stoppt weiterarbeiten über nacht automatisch fortsetzen auto continue nach reset weiter usage limit reached",
        body: [
          "Stoppt das Limit eine Session, wartet FORGE auf den Reset und schickt dann selbst eine Nachricht, damit die KI dort weitermacht. Der Chat zeigt, wann das passiert.",
          {
            list: [
              "Eine Session setzt FORGE höchstens dreimal hintereinander fort. Danach wartet es auf deine nächste Nachricht.",
              "FORGE muss dafür geöffnet sein.",
              "Ist die Zeit des Resets unbekannt, prüft FORGE alle 15 Minuten.",
              "**Nicht automatisch weitermachen** im Chat bricht es für diese Session ab.",
            ],
          },
          "Der Schalter heißt **Nach Nutzungslimit weitermachen** und steht unter **Einstellungen > Nutzung**. Er ist standardmäßig an.",
          "Willst du nicht warten, wechsle im Modellmenü zu einem anderen Anbieter. Der Verlauf geht mit. Siehe [Modelle](models).",
        ],
      },
      en: {
        title: "Continue automatically after the limit",
        keywords: "usage limit reached what now session stops keep working overnight resume automatically auto continue after reset limit hit",
        body: [
          "If the limit stops a session, FORGE waits for the reset and then sends a message itself so that the AI goes on from there. The chat shows when that happens.",
          {
            list: [
              "FORGE continues a session at most three times in a row. After that it waits for your next message.",
              "FORGE has to be open for this.",
              "If the reset time is unknown, FORGE checks every 15 minutes.",
              "**Don't continue automatically** in the chat cancels it for this session.",
            ],
          },
          "The switch is called **Continue after usage limit** and is under **Settings > Usage**. It is on by default.",
          "If you do not want to wait, change to another provider in the model menu. The history goes along. See [Models](models).",
        ],
      },
    },
    {
      id: "session",
      de: {
        title: "Verbrauch einer Session",
        keywords: "tokens pro session kosten einer session api preis dollar anteil am limit cache gelesen eingabe ausgabe was hat das gekostet /usage",
        body: [
          "Im Eingabefeld zeigt eine Anzeige, wie viel vom Limit diese Session ungefähr verbraucht hat. Ein Klick öffnet **Verbrauch der Session** mit den Tokens nach Art, der Zahl der Durchläufe und dem Anteil an den Limits.",
          {
            list: [
              "**Kosten:** Der Betrag zeigt den Gegenwert zu API-Preisen. Dein Abo rechnet ihn nicht ab.",
              "**Anteil am Limit:** Das ist eine Schätzung. Claude Code meldet nur, wie voll ein Limit für das ganze Konto ist. FORGE verteilt den Anstieg nach den Durchläufen, die es selbst gezählt hat.",
              "**Codex und Antigravity:** Hier siehst du die Tokens und den Stand des ganzen Kontos. Einen Anteil je Session gibt es nicht.",
            ],
          },
        ],
      },
      en: {
        title: "Usage of a session",
        keywords: "tokens per session cost of a session api price dollars share of the limit cache read input output what did this cost /usage",
        body: [
          "In the input field a display shows roughly how much of the limit this session has used. A click opens **Session usage** with the tokens by kind, the number of runs and the share of the limits.",
          {
            list: [
              "**Cost:** the amount shows the worth at API prices. Your plan does not bill it.",
              "**Share of the limit:** this is an estimate. Claude Code only reports how full a limit is for the whole account. FORGE splits the rise by the runs it counted itself.",
              "**Codex and Antigravity:** here you see the tokens and the state of the whole account. There is no share per session.",
            ],
          },
        ],
      },
    },
    {
      id: "save",
      de: {
        title: "Warum ein Limit schnell voll ist",
        keywords: "limit zu schnell voll verbraucht viel sparen tokens sparen weniger verbrauch kontingent weg warum so viel verbrauch senken was den verbrauch treibt",
        body: [
          "Unter **Einstellungen > Nutzung** nennt der Abschnitt **Was den Verbrauch treibt** bei Claude die Ursachen aus deinen Sessions. Das hilft:",
          {
            head: ["Ursache", "Was hilft"],
            rows: [
              ["Lange Gespräche: Jede Nachricht schickt den ganzen Verlauf mit.", "Früher mit `/compact` komprimieren oder eine neue Session starten."],
              ["Pausen über eine Stunde: Das Gespräch wird neu berechnet.", "Nach langen Pausen in einer neuen Session weitermachen."],
              ["Viele Subagenten", "**Denkaufwand der Subagenten** unter **Einstellungen > Anbieter** senken."],
              ["Viele Sessions oder Agenten gleichzeitig", "Weniger parallel laufen lassen."],
              ["Höchster Aufwand", "Auf eine niedrigere Stufe stellen, wo sie reicht."],
              ["Viel dauerhafter Kontext", "[Regeln](rules), Skills und [MCP-Server](extensions) prüfen und kürzen."],
              ["Große Ausgaben von Werkzeugen", "Lange Logs begrenzen."],
            ],
          },
          "Auch **Volles Kontextfenster bei 1M-Modellen** unter **Einstellungen > Sessions** verbraucht das Abo schneller. Bei neuen Installationen ist es an.",
        ],
      },
      en: {
        title: "Why a limit fills up quickly",
        keywords: "limit full too fast uses a lot save tokens reduce usage quota gone why so much lower usage what drives your usage",
        body: [
          "Under **Settings > Usage** the section **What drives your usage** names the causes from your sessions with Claude. This helps:",
          {
            head: ["Cause", "What helps"],
            rows: [
              ["Long conversations: every message sends the whole history.", "Compact earlier with `/compact` or start a new session."],
              ["Breaks of over an hour: the conversation is processed again.", "Continue in a new session after long breaks."],
              ["Many subagents", "Lower **Subagent thinking effort** under **Settings > Providers**."],
              ["Many sessions or agents at once", "Run fewer in parallel."],
              ["Maximum effort", "Use a lower level where it is enough."],
              ["Large always-on context", "Check and shorten [rules](rules), skills and [MCP servers](extensions)."],
              ["Large tool results", "Limit long logs."],
            ],
          },
          "**Full context window for 1M models** under **Settings > Sessions** also uses the plan faster. On new installations it is on.",
        ],
      },
    },
    {
      id: "missing",
      de: {
        title: "Keine Nutzung zu sehen",
        keywords: "nutzung nicht abrufbar claude code meldet keine nutzungsdaten der anbieter nennt keine limits leer fehlt anzeige",
        body: [
          {
            list: [
              "**Claude:** Nutzungsdaten gibt es nur mit einem Claude-Abo (Pro, Max oder Ultra).",
              "**Nutzung nicht abrufbar:** Das Programm des Anbieters hat nicht geantwortet. Prüfe unter **Einstellungen > Anbieter**, ob du angemeldet bist, und klicke dann auf **Nutzung aktualisieren**.",
              "**Codex oder Antigravity fehlt:** Unter **Einstellungen > Nutzung** stehen nur Anbieter, die eingeschaltet und angemeldet sind.",
            ],
          },
        ],
      },
      en: {
        title: "No usage shown",
        keywords: "usage not available claude code reports no usage data the provider reports no limits empty missing display",
        body: [
          {
            list: [
              "**Claude:** usage data is only available with a Claude subscription (Pro, Max or Ultra).",
              "**Usage not available:** the program of the provider did not answer. Check under **Settings > Providers** whether you are signed in, then click **Refresh usage**.",
              "**Codex or Antigravity is missing:** **Settings > Usage** only lists providers that are switched on and signed in.",
            ],
          },
        ],
      },
    },
  ],
});
