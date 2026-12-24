import { definePage } from "../types";

export default definePage({
  de: {
    title: "Tagesbericht",
    lead: "Was an einem Tag passiert ist: Sessions, Agenten, Commits, Anrufe, Arbeitszeit der KI und was noch offen ist.",
    keywords: "bericht rückblick zusammenfassung tag statistik auswertung was wurde gemacht",
  },
  en: {
    title: "Daily report",
    lead: "What happened on a day: sessions, agents, commits, calls, the AI's working time and what is still open.",
    keywords: "report review summary day statistics evaluation what was done tagesbericht",
  },
  sections: [
    {
      id: "open",
      de: {
        title: "Bericht öffnen",
        keywords: "wo finde ich den tagesbericht was ist heute passiert gestern anderer tag nur ein projekt",
        body: [
          {
            list: [
              "Auf der Startseite über **Tagesbericht**.",
              "Mit [[Strg+K]] und dem Wort „Tagesbericht“.",
              "Für ein einzelnes Projekt per Rechtsklick auf das Projekt und **Tagesbericht**.",
            ],
          },
          "Oben wechselst du den Tag und wählst zwischen allen Projekten und einem einzelnen. Der Bericht braucht keine Einrichtung und entsteht aus dem, was FORGE ohnehin speichert.",
          "Du kannst auch die KI fragen: „Was ist heute passiert?“ Das geht im Chat und [am Telefon](phone).",
        ],
      },
      en: {
        title: "Open the report",
        keywords: "where is the daily report what happened today yesterday other day only one project",
        body: [
          {
            list: [
              "On the home page with **Daily report**.",
              "With [[Ctrl+K]] and the words “daily report”.",
              "For a single project, right-click the project and choose **Daily report**.",
            ],
          },
          "At the top you change the day and choose between all projects and a single one. The report needs no setup and is made from what FORGE stores anyway.",
          "You can also ask the AI: “What happened today?” This works in the chat and [on the phone](phone).",
        ],
      },
    },
    {
      id: "contents",
      de: {
        title: "Was im Bericht steht",
        keywords: "jetzt offen sessions agenten commits anrufe auto-commit liste gekürzt",
        body: [
          {
            head: ["Bereich", "Inhalt"],
            rows: [
              ["**Jetzt offen**", "Rückfragen, Pläne, Freigaben und Fehler, die auf dich warten. **Beantworten** führt zur Session."],
              ["**Sessions**", "Alle Sessions, die an dem Tag gearbeitet haben, mit Zeitraum und Durchläufen"],
              ["**Parallele Agenten**", "Agenten mit ihrem Stand, zum Beispiel **Zusammengeführt** oder **Entscheidung nötig**"],
              ["**Commits**", "Commits des Tages, mit Hinweis auf Auto-Commits und Agenten"],
              ["**Anrufe**", "Telefonate mit FORGE"],
            ],
          },
          "Ein Klick öffnet die Session, den Agenten oder den Commit. Sehr viele Einträge kürzt FORGE und sagt es dazu.",
        ],
      },
      en: {
        title: "What the report shows",
        keywords: "open now sessions agents commits calls auto-commit list truncated",
        body: [
          {
            head: ["Area", "Contents"],
            rows: [
              ["**Open now**", "Questions, plans, approvals and errors waiting for you. **Answer** leads to the session."],
              ["**Sessions**", "All sessions that worked on the day, with time range and turns"],
              ["**Parallel agents**", "Agents with their state, for example **Merged** or **Decision needed**"],
              ["**Commits**", "Commits of the day, with auto-commits and agents marked"],
              ["**Calls**", "Phone calls with FORGE"],
            ],
          },
          "A click opens the session, the agent or the commit. FORGE shortens very long lists and says so.",
        ],
      },
    },
    {
      id: "numbers",
      de: {
        title: "Arbeitszeit und Tokens verstehen",
        keywords: "neue tokens cache kontext aus dem cache diagramm letzte 14 tage nach projekt arbeitszeit durch forge verbrauch",
        body: [
          {
            head: ["Wert", "Bedeutung"],
            rows: [
              ["**Die KI hat gearbeitet**", "Summe der Arbeitszeit aller Sessions. Laufen mehrere gleichzeitig, kann sie länger sein als die vergangene Zeit."],
              ["**Uhrzeit aktiv**", "Zeit, in der mindestens eine Session gearbeitet hat"],
              ["**Neue Tokens**", "Was die KI geschrieben und neu gelesen hat"],
              ["**Kontext aus dem Cache**", "Der bisherige Verlauf, den die KI bei jeder Anfrage erneut liest. Er steht für sich und ist nicht in den neuen Tokens enthalten."],
              ["**Durch FORGE**", "Was FORGE selbst verbraucht hat, etwa für Titel und Commit-Nachrichten"],
            ],
          },
          "Darunter stehen die Verteilung **Über den Tag**, **Letzte 14 Tage** und **Nach Projekt**. Jedes Diagramm lässt sich als Tabelle anzeigen und kopieren. Wie viel von deinem Abo übrig ist, zeigt [Nutzung](usage).",
        ],
      },
      en: {
        title: "Understand working time and tokens",
        keywords: "new tokens cache context from the cache chart last 14 days by project working time by forge usage",
        body: [
          {
            head: ["Value", "Meaning"],
            rows: [
              ["**The AI worked**", "Total working time of all sessions. If several run at once, it can be longer than the time that passed."],
              ["**Clock time active**", "Time in which at least one session worked"],
              ["**New tokens**", "What the AI wrote and newly read"],
              ["**Context from the cache**", "The history so far, which the AI reads again with every request. It is shown separately and is not part of the new tokens."],
              ["**By FORGE**", "What FORGE itself used, for example for titles and commit messages"],
            ],
          },
          "Below are the charts **Over the day**, **Last 14 days** and **By project**. Every chart can be shown as a table and copied. [Usage](usage) shows how much of your plan is left.",
        ],
      },
    },
    {
      id: "summary",
      de: {
        title: "Den Tag zusammenfassen lassen",
        keywords: "zusammenfassen text standup daily bericht schreiben kunde arbeitsnachweis",
        body: [
          "**Zusammenfassen** lässt die KI aus den Fakten des Berichts einen kurzen Text schreiben. Du kannst ihn kopieren, etwa für ein Standup. Er zählt wie andere kurze Texte auf dein Abo. Wer ihn schreibt, legst du unter **Einstellungen > Anbieter > Schreibt kurze Texte** fest.",
        ],
      },
      en: {
        title: "Have the day summarized",
        keywords: "summarize text standup daily write report client",
        body: [
          "**Summarize** lets the AI write a short text from the facts of the report. You can copy it, for a standup for example. Like other short texts, it counts towards your plan. Choose who writes it under **Settings > Providers > Writes short texts**.",
        ],
      },
    },
  ],
});
