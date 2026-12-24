import { definePage } from "../types";

export default definePage({
  de: {
    title: "Regeln",
    lead: "Der KI dauerhaft sagen, wie sie arbeiten soll: für alle Projekte, für ein Projekt oder nur für dich.",
    keywords: "claude.md agents.md gemini.md anweisungen vorgaben memory gedächtnis system prompt instructions regeln datei",
  },
  en: {
    title: "Rules",
    lead: "Tell the AI once how to work: for all projects, for one project or only for you.",
    keywords: "claude.md agents.md gemini.md instructions guidelines memory system prompt custom instructions rules file",
  },
  sections: [
    {
      id: "files",
      de: {
        title: "Welche Datei wofür gilt",
        keywords: "claude.md agents.md claude.local.md gemini.md wo liegt welche datei liest codex unterschied global projekt lokal pfad",
        body: [
          "Regeln sind Markdown-Dateien. Die KI liest sie in jeder Session. Die globalen Regeln gelten zusätzlich zu denen des Projekts.",
          {
            head: ["Bereich", "Claude Code", "Codex", "Antigravity"],
            rows: [
              ["Alle Projekte", "`~/.claude/CLAUDE.md`", "`~/.codex/AGENTS.md`", "`~/.gemini/config/AGENTS.md`"],
              ["Ein Projekt, wird committet", "`CLAUDE.md` oder `.claude/CLAUDE.md`", "`AGENTS.md`", "`AGENTS.md`"],
              ["Ein Projekt, nur für dich", "`CLAUDE.local.md`, nicht im Git", "gibt es nicht", "gibt es nicht"],
            ],
          },
          "Hat ein Projekt keine `AGENTS.md`, bekommen Codex und Antigravity in FORGE die `CLAUDE.md` des Projekts. Du brauchst also nicht beide Dateien.",
          { note: "Hast du für Antigravity schon eine `~/.gemini/GEMINI.md`, bearbeitet FORGE diese weiter." },
        ],
      },
      en: {
        title: "Which file applies where",
        keywords: "claude.md agents.md claude.local.md gemini.md where is it which file does codex read difference global project local path",
        body: [
          "Rules are Markdown files. The AI reads them in every session. The global rules apply in addition to those of the project.",
          {
            head: ["Scope", "Claude Code", "Codex", "Antigravity"],
            rows: [
              ["All projects", "`~/.claude/CLAUDE.md`", "`~/.codex/AGENTS.md`", "`~/.gemini/config/AGENTS.md`"],
              ["One project, committed", "`CLAUDE.md` or `.claude/CLAUDE.md`", "`AGENTS.md`", "`AGENTS.md`"],
              ["One project, only for you", "`CLAUDE.local.md`, not in Git", "does not exist", "does not exist"],
            ],
          },
          "If a project has no `AGENTS.md`, Codex and Antigravity get the `CLAUDE.md` of the project in FORGE. So you do not need both files.",
          { note: "If you already have a `~/.gemini/GEMINI.md` for Antigravity, FORGE goes on editing that one." },
        ],
      },
    },
    {
      id: "global",
      de: {
        title: "Globale Regeln bearbeiten",
        keywords: "regeln für alle projekte immer deutsch antworten standardanweisung globale claude.md ändern einstellungen globale regeln",
        body: [
          {
            steps: [
              "Öffne **Einstellungen > Globale Regeln**.",
              "Hast du mehrere Anbieter eingeschaltet, wähle oben, für wen die Regeln gelten. Jeder Anbieter liest seine eigene Datei.",
              "Gibt es die Datei noch nicht, klicke auf **Anlegen**.",
              "Schreib deine Regeln. FORGE speichert eine Sekunde nach dem letzten Tastendruck.",
            ],
          },
          "**Aus Claude Code übernehmen** kopiert bei Codex und Antigravity deine Regeln von Claude Code in den Editor. **Vorschau** zeigt den Text formatiert.",
          "Die Regeln gelten auch, wenn du das Programm im Terminal startest.",
        ],
      },
      en: {
        title: "Edit global rules",
        keywords: "rules for all projects always answer in english default instruction change global claude.md settings global rules",
        body: [
          {
            steps: [
              "Open **Settings > Global rules**.",
              "If several providers are switched on, choose at the top whose rules these are. Each provider reads its own file.",
              "If the file does not exist yet, click **Create**.",
              "Write your rules. FORGE saves one second after the last key.",
            ],
          },
          "For Codex and Antigravity, **Take over from Claude Code** copies your Claude Code rules into the editor. **Preview** shows the text formatted.",
          "The rules also apply when you start the program in the terminal.",
        ],
      },
    },
    {
      id: "project",
      de: {
        title: "Projektregeln bearbeiten",
        keywords: "regeln für ein projekt claude.md anlegen projekt claude.md bearbeiten persönliche regeln nur für mich nicht committen claude.local.md",
        body: [
          {
            steps: [
              "Öffne das Projekt und darin den Reiter **Einstellungen**.",
              "Öffne **Regeln**.",
              "Wähle die Datei: **Global (alle Projekte)**, **Projekt (CLAUDE.md, wird committet)** oder **Nur für dich (CLAUDE.local.md, nicht im Git)**.",
              "Bearbeite den Text. FORGE speichert von selbst.",
            ],
          },
          "Die Datei liegt im Projektordner. Wird sie committet, gilt sie für alle, die am Repository arbeiten.",
        ],
      },
      en: {
        title: "Edit project rules",
        keywords: "rules for one project create claude.md edit project claude.md personal rules only for me not committed claude.local.md",
        body: [
          {
            steps: [
              "Open the project and in it the tab **Settings**.",
              "Open **Rules**.",
              "Choose the file: **Global (all projects)**, **Project (CLAUDE.md, committed)** or **Only for you (CLAUDE.local.md, not in Git)**.",
              "Edit the text. FORGE saves by itself.",
            ],
          },
          "The file is in the project folder. If it is committed, it applies to everyone who works on the repository.",
        ],
      },
    },
    {
      id: "good-rules",
      de: {
        title: "Was in die Regeln gehört",
        keywords: "beispiel claude.md gute regeln schreiben tipps länge zu lang kürzen skill liest nur die ersten kb unterschied projektwissen",
        body: [
          "Schreib kurze, prüfbare Sätze. Zum Beispiel:",
          { code: "# Projektregeln\n\n- Paketmanager ist pnpm, nie npm.\n- Vor dem Commit `pnpm lint` ausführen.\n- UI-Texte auf Deutsch, Code auf Englisch.\n- Neue Bausteine zuerst in components/shared suchen." },
          "Die Regeln gehen in jede Session ein und verbrauchen Kontext. FORGE warnt, wenn die Datei für Codex größer als 32 KB oder für Antigravity größer als 23 KB ist, weil die Programme den Rest nicht lesen.",
          {
            list: [
              "Anleitungen für einzelne Aufgaben gehören in einen Skill. Siehe [Erweiterungen](extensions).",
              "Entscheidungen, Abläufe und Stolperfallen gehören ins [Projektwissen](knowledge).",
              "Was die KI auf keinen Fall tun darf, sperrst du in der [Sperrliste](blocklist). Regeln sind Anweisungen, keine Sperre.",
            ],
          },
        ],
      },
      en: {
        title: "What belongs in the rules",
        keywords: "example claude.md write good rules tips length too long shorten skill only reads the first kb difference project knowledge",
        body: [
          "Write short sentences that can be checked. For example:",
          { code: "# Project rules\n\n- The package manager is pnpm, never npm.\n- Run `pnpm lint` before every commit.\n- Interface texts and code in English.\n- Look in components/shared before building something new." },
          "The rules go into every session and use context. FORGE warns if the file is larger than 32 KB for Codex or 23 KB for Antigravity, because the programs do not read the rest.",
          {
            list: [
              "Instructions for single tasks belong in a skill. See [Extensions](extensions).",
              "Decisions, procedures and pitfalls belong in the [project knowledge](knowledge).",
              "What the AI must never do is blocked in the [blocklist](blocklist). Rules are instructions, not a block.",
            ],
          },
        ],
      },
    },
    {
      id: "outside-changes",
      de: {
        title: "Datei wurde von außen geändert",
        keywords: "konflikt die datei wurde inzwischen außerhalb von forge geändert neu laden überschreiben editor vs code",
        body: [
          "Ändert die KI oder ein anderer Editor die Datei, während du hier schreibst, zeigt FORGE einen Hinweis und speichert erst einmal nicht. Lade die Datei neu oder behalte deinen Text. Bis dahin kannst du nicht zu einer anderen Datei wechseln.",
        ],
      },
      en: {
        title: "File was changed outside FORGE",
        keywords: "conflict the file was changed outside forge reload overwrite editor vs code",
        body: [
          "If the AI or another editor changes the file while you write here, FORGE shows a notice and does not save for now. Reload the file or keep your text. Until then you cannot switch to another file.",
        ],
      },
    },
  ],
});
