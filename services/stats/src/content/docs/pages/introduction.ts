import { definePage } from "../types";

export default definePage({
  de: {
    title: "Was ist FORGE?",
    lead: "Eine Desktop-App, die Claude Code, Codex und Antigravity in deinen Projekten startet und alles drumherum in ein Fenster bringt.",
    keywords: "überblick einführung funktionen features was kann forge wozu",
  },
  en: {
    title: "What is FORGE?",
    lead: "A desktop app that starts Claude Code, Codex and Antigravity in your projects and puts everything around them in one window.",
    keywords: "overview introduction features what can forge do why",
  },
  sections: [
    {
      id: "how-it-works",
      de: {
        title: "So funktioniert es",
        keywords: "architektur api key api-schlüssel ersetzt claude code eigenes konto abo",
        body: [
          "FORGE ersetzt Claude Code, Codex und Antigravity nicht, sondern startet sie. Die Arbeit machen die offiziellen Programme auf deinem Rechner, mit deinem eigenen Konto und ohne API-Schlüssel.",
          "Von FORGE kommen das Fenster, die [Freigaben](permissions), die [Sperrliste](blocklist), Git, [parallele Agenten](agents), [Vorschau](preview) und [Projektwissen](knowledge). Die `CLAUDE.md`, die `AGENTS.md` und die Einstellungen jedes Programms gelten wie gewohnt.",
          { shot: "session", caption: "Eine Session: Werkzeugaufrufe, Antwort und Commit stehen in einem Verlauf." },
        ],
      },
      en: {
        title: "How it works",
        keywords: "architecture api key replace claude code own account subscription",
        body: [
          "FORGE does not replace Claude Code, Codex and Antigravity, it starts them. The official programs do the work on your computer, with your own account and without an API key.",
          "FORGE adds the window, the [approvals](permissions), the [blocklist](blocklist), Git, [parallel agents](agents), the [preview](preview) and the [project knowledge](knowledge). Your `CLAUDE.md`, `AGENTS.md` and the settings of each program apply as usual.",
          { shot: "session", caption: "A session: tool calls, answer and commit in one thread." },
        ],
      },
    },
    {
      id: "terms",
      de: {
        title: "Begriffe",
        keywords: "glossar bedeutung was bedeutet was ist eine session agent worktree durchlauf",
        body: [
          {
            head: ["Begriff", "Bedeutung"],
            rows: [
              ["Projekt", "Ein Ordner auf deinem Rechner, meist ein Git-Repository. Siehe [Projekte](projects)."],
              ["Session", "Eine Unterhaltung mit der KI in einem Projekt. Siehe [Sessions](sessions)."],
              ["Anbieter", "Das Programm, das eine Session führt: Claude Code, Codex oder Antigravity. Siehe [Anbieter](providers)."],
              ["Durchlauf", "Alles von deiner Nachricht bis zur fertigen Antwort, mit allen Werkzeugaufrufen dazwischen."],
              ["Agent", "Eine Session, die in einer eigenen Kopie des Projekts auf einem eigenen Branch arbeitet. Siehe [Parallele Agenten](agents)."],
              ["Rechteprofil", "Legt fest, wann die KI dich fragt. Siehe [Rechteprofile](permissions)."],
            ],
          },
        ],
      },
      en: {
        title: "Terms",
        keywords: "glossary meaning what is a session agent worktree run",
        body: [
          {
            head: ["Term", "Meaning"],
            rows: [
              ["Project", "A folder on your computer, usually a Git repository. See [Projects](projects)."],
              ["Session", "A conversation with the AI in a project. See [Sessions](sessions)."],
              ["Provider", "The program that leads a session: Claude Code, Codex or Antigravity. See [Providers](providers)."],
              ["Run", "Everything from your message to the finished answer, with all tool calls in between."],
              ["Agent", "A session that works in its own copy of the project on its own branch. See [Parallel agents](agents)."],
              ["Permission profile", "Decides when the AI asks you. See [Permission profiles](permissions)."],
            ],
          },
        ],
      },
    },
    {
      id: "name",
      de: {
        title: "Der Name ist noch nicht final",
        keywords: "arbeitstitel umbenennung name forge heißt später anders neuer name",
        body: [
          "FORGE ist ein Arbeitstitel. Die App kann später anders heißen.",
        ],
      },
      en: {
        title: "The name is not final",
        keywords: "working title rename name forge new name later",
        body: [
          "FORGE is a working title. The app may get a different name later.",
        ],
      },
    },
    {
      id: "cost",
      de: {
        title: "Kosten und Lizenz",
        keywords: "preis kostenlos gratis open source agpl lizenz bezahlen firma kommerziell spenden",
        body: [
          "FORGE ist kostenlos und Open Source unter der Lizenz AGPL-3.0, auch für Firmen. Du brauchst nur ein Konto bei dem Anbieter, mit dem du arbeiten willst: Anthropic, OpenAI oder Google.",
          "Wer eine veränderte Fassung weitergibt oder als Dienst anbietet, muss deren Quellcode unter der AGPL offenlegen. Eine kommerzielle Lizenz ohne diese Pflicht gibt es bei [Vanturis](https://vanturis.de).",
        ],
      },
      en: {
        title: "Cost and license",
        keywords: "price free open source agpl license pay company commercial donate",
        body: [
          "FORGE is free and open source under the AGPL-3.0 license, for companies too. You only need an account with the provider you want to work with: Anthropic, OpenAI or Google.",
          "If you pass on a modified version or offer it as a service, you have to publish its source code under the AGPL. A commercial license without that duty is available from [Vanturis](https://vanturis.de).",
        ],
      },
    },
  ],
});
