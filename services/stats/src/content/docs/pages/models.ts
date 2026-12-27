import { definePage } from "../types";

export default definePage({
  de: {
    title: "Modell und Effort",
    lead: "Ein Menü im Eingabefeld legt fest, wer die Session führt, mit welchem Modell und wie gründlich es nachdenkt.",
    keywords: "ki modell auswählen opus sonnet haiku fable gpt gemini anbieter wechseln denkaufwand",
  },
  en: {
    title: "Model and effort",
    lead: "One menu in the input decides who leads the session, with which model and how thoroughly it thinks.",
    keywords: "choose ai model opus sonnet haiku fable gpt gemini switch provider thinking",
  },
  sections: [
    {
      id: "choose",
      de: {
        title: "Modell wählen",
        keywords: "modell wechseln ändern anderes modell opus sonnet haiku ältere modelle wo stelle ich das modell ein modellmenü ausgegraut",
        body: [
          {
            steps: [
              "Klick unten rechts im Eingabefeld auf den Knopf mit dem Namen des Modells.",
              "Wähle unter **Modell** einen Eintrag. Frühere Versionen stehen unter **Ältere Modelle**.",
            ],
          },
          "Die Wahl gilt für diese Session ab der nächsten Nachricht. Solange die KI arbeitet, ist das Menü gesperrt. Welche Modelle es gibt, sagt das Programm des Anbieters.",
          "In der [Suche](search) findest du den Wechsel unter **Modell wechseln**.",
        ],
      },
      en: {
        title: "Choose a model",
        keywords: "switch change model other model opus sonnet haiku older models where do i set the model menu greyed out",
        body: [
          {
            steps: [
              "Click the button with the name of the model at the bottom right of the input.",
              "Choose an entry under **Model**. Earlier versions are under **Older models**.",
            ],
          },
          "The choice applies to this session from the next message on. While the AI is working, the menu is locked. The provider's program says which models there are.",
          "In the [search](search) you find the switch under **Switch model**.",
        ],
      },
    },
    {
      id: "effort",
      de: {
        title: "Effort: wie gründlich die KI nachdenkt",
        keywords: "denkaufwand aufwand thinking nachdenken low medium high xhigh max ultrathink reasoning gründlicher schneller subagenten",
        body: [
          "Im selben Menü öffnet **Effort** die Stufen. Höher ist genauer, aber langsamer und verbraucht mehr vom Abo. Claude Code kennt `low`, `medium`, `high`, `xhigh` und `max`. Bei Codex und Antigravity hängen die Stufen vom Modell ab. Kennt ein Modell keine, fehlt der Punkt.",
          "**Subagenten:** Unter **Einstellungen > Anbieter** stellst du für Claude Code und Codex ein, wie gründlich ihre Helfer nachdenken. Eine niedrigere Stufe schont das Limit. Für Antigravity gibt es das nicht.",
        ],
      },
      en: {
        title: "Effort: how thoroughly the AI thinks",
        keywords: "thinking effort reasoning low medium high xhigh max ultrathink more thorough faster subagents denkaufwand",
        body: [
          "In the same menu, **Effort** opens the levels. Higher is more accurate, but slower and uses more of your subscription. Claude Code knows `low`, `medium`, `high`, `xhigh` and `max`. With Codex and Antigravity the levels depend on the model. If a model has none, the entry is missing.",
          "**Subagents:** Under **Settings > Providers** you set for Claude Code and Codex how thoroughly their helpers think. A lower level saves the limit. Antigravity does not have this.",
        ],
      },
    },
    {
      id: "defaults",
      de: {
        title: "Standard für neue Sessions",
        keywords: "standardmodell voreinstellung default dauerhaft festlegen pro projekt anderes modell immer opus",
        body: [
          {
            head: ["Wo", "Gilt für"],
            rows: [
              ["**Einstellungen > Anbieter**", "Alle Projekte: wer neue Sessions führt, dazu Modell und Effort je Anbieter"],
              ["**Projekt-Einstellungen > Allgemein**", "Neue Sessions in diesem Projekt, je Anbieter einzeln"],
              ["Menü im Eingabefeld", "Nur diese Session"],
            ],
          },
          "Die engere Einstellung gewinnt. Bei Claude Code ist Opus mit hohem Aufwand voreingestellt. Die anderen Anbieter nehmen ihr eigenes Standardmodell, solange du nichts wählst.",
        ],
      },
      en: {
        title: "Default for new sessions",
        keywords: "default model preset permanently per project different model always opus",
        body: [
          {
            head: ["Where", "Applies to"],
            rows: [
              ["**Settings > Providers**", "All projects: who leads new sessions, plus model and effort per provider"],
              ["**Project settings > General**", "New sessions in this project, separately per provider"],
              ["Menu in the input", "Only this session"],
            ],
          },
          "The narrower setting wins. Claude Code starts with Opus at high effort. The other providers take their own default model until you choose one.",
        ],
      },
    },
    {
      id: "switch-provider",
      de: {
        title: "Anbieter in einer Session wechseln",
        keywords: "von claude zu codex wechseln antigravity gemini mitten im chat verlauf mitnehmen limit erreicht anderer anbieter führt",
        body: [
          "Eine Session kann mitten im Gespräch von Claude Code zu Codex oder Antigravity wechseln und zurück, zum Beispiel wenn ein Limit erreicht ist.",
          {
            steps: [
              "Warte, bis die KI fertig ist, oder stopp sie.",
              "Öffne das Modellmenü. Unter **Führt** stehen alle eingeschalteten [Anbieter](providers).",
              "Fahr auf den gewünschten Anbieter und wähle ein Modell oder **Standardmodell**.",
              "Schreib weiter. Der bisherige Verlauf geht mit der nächsten Nachricht mit.",
            ],
          },
          {
            list: [
              "Der neue Anbieter bekommt das Gespräch als Text. Von sehr langen Verläufen geht nur der letzte Teil mit.",
              "Wechselst du zurück, setzt der frühere Anbieter sein altes Gespräch fort und bekommt dazu, was seitdem war.",
              "Modell und Effort kommen aus den Vorgaben des neuen Anbieters, Fast Mode geht aus.",
              "Dateien kannst du danach nur bis zum Wechsel [zurücksetzen](sessions).",
              "Eine aus dem Terminal geöffnete Session wechselt erst, wenn du sie in FORGE fortgesetzt hast.",
            ],
          },
        ],
      },
      en: {
        title: "Switch the provider within a session",
        keywords: "switch from claude to codex antigravity gemini mid chat keep history limit reached other provider leads",
        body: [
          "A session can switch from Claude Code to Codex or Antigravity and back in the middle of the conversation, for example when a limit is reached.",
          {
            steps: [
              "Wait until the AI is done, or stop it.",
              "Open the model menu. Under **Led by** you see all [providers](providers) that are switched on.",
              "Point at the provider you want and choose a model or **Default model**.",
              "Go on writing. The history so far goes along with the next message.",
            ],
          },
          {
            list: [
              "The new provider gets the conversation as text. Of very long histories only the last part goes along.",
              "If you switch back, the earlier provider continues its old conversation and also gets what happened since.",
              "Model and effort come from the defaults of the new provider, Fast Mode is switched off.",
              "After that you can [reset files](sessions) only as far back as the switch.",
              "A session opened from the terminal can only switch once you have continued it in FORGE.",
            ],
          },
        ],
      },
    },
    {
      id: "fast-mode",
      de: {
        title: "Fast Mode",
        keywords: "schneller antworten tempo geschwindigkeit extra usage nutzungsguthaben kosten blitz langsam",
        body: [
          "Fast Mode liefert schnellere Antworten und verbraucht dafür mehr. Du schaltest ihn im Modellmenü unten neben dem Effort ein, sobald die Session begonnen hat und das Modell ihn unterstützt. FORGE fragt vorher nach.",
          {
            head: ["Anbieter", "Was er kostet"],
            rows: [
              ["Claude Code", "Bis zu 2,5-mal schneller. Läuft bei einem Claude-Abo nur über Nutzungsguthaben (Extra Usage), nicht über das Kontingent. Ohne Guthaben bleibt er aus."],
              ["Codex", "Bis zu doppelt so schnell. Verbraucht mehr vom Limit deines ChatGPT-Abos, ohne Zusatzkosten."],
              ["Antigravity", "Bietet keinen Fast Mode."],
            ],
          },
          "Ist er angefordert, läuft aber nicht, steht der Grund im Modellmenü neben dem Schalter.",
        ],
      },
      en: {
        title: "Fast Mode",
        keywords: "faster answers speed extra usage credits cost lightning slow",
        body: [
          "Fast Mode gives faster answers and uses more for it. You switch it on at the bottom of the model menu, next to the effort, once the session has begun and if the model supports it. FORGE asks first.",
          {
            head: ["Provider", "What it costs"],
            rows: [
              ["Claude Code", "Up to 2.5 times faster. With a Claude subscription it runs on usage credits (extra usage) only, not on the plan's limits. Without credits it stays off."],
              ["Codex", "Up to twice as fast. Uses more of your ChatGPT plan's limit, at no extra cost."],
              ["Antigravity", "Has no Fast Mode."],
            ],
          },
          "If it is requested but not running, the model menu gives the reason next to the switch.",
        ],
      },
    },
    {
      id: "context-window",
      de: {
        title: "Kontextfenster",
        keywords: "1m 1 million tokens kontext größe wie viel kann sich die ki merken 400k autocompact automatisch komprimieren /context belegung",
        body: [
          "Das Kontextfenster begrenzt, wie viel Verlauf das Modell auf einmal sieht. Der Befehl `/context` zeigt, wie viel davon belegt ist.",
          {
            head: ["Einstellung unter **Einstellungen > Sessions**", "Standard", "Wirkung"],
            rows: [
              ["**Volles Kontextfenster bei 1M-Modellen**", "An", "Claude Code komprimiert erst kurz vor 1 Million Tokens statt bei etwa 400.000. Das verbraucht das Abo schneller."],
              ["**Lange Sessions im Leerlauf komprimieren**", "An", "Claude Code fasst ein Gespräch ab 200.000 Tokens nach etwa 54 Minuten Leerlauf zusammen. Die nächste Nachricht wird dadurch günstiger."],
            ],
          },
          "Beide gelten für Claude Code und wirken ab dem nächsten Start einer Session. Wie du selbst komprimierst, steht unter [Sessions](sessions).",
        ],
      },
      en: {
        title: "Context window",
        keywords: "1m 1 million tokens context size how much can the ai remember 400k autocompact compact automatically /context usage",
        body: [
          "The context window limits how much history the model sees at once. The command `/context` shows how much of it is used.",
          {
            head: ["Setting under **Settings > Sessions**", "Default", "Effect"],
            rows: [
              ["**Full context window for 1M models**", "On", "Claude Code compacts only shortly before 1 million tokens instead of at about 400,000. This uses up the plan faster."],
              ["**Compact long idle sessions**", "On", "Claude Code summarizes a conversation of 200,000 tokens or more after about 54 idle minutes. That makes the next message cheaper."],
            ],
          },
          "Both apply to Claude Code and take effect the next time a session starts. How to compact by hand is described under [Sessions](sessions).",
        ],
      },
    },
  ],
});
