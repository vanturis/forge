import { definePage } from "../types";

export default definePage({
  de: {
    title: "Benachrichtigungen und Töne",
    lead: "FORGE meldet sich, wenn die KI fertig ist, dich braucht oder ein Fehler auftritt.",
    keywords: "hinweise meldungen notification signal ton sound",
  },
  en: {
    title: "Notifications and sounds",
    lead: "FORGE lets you know when the AI is done, needs you or an error occurs.",
    keywords: "alerts messages notification signal sound",
  },
  sections: [
    {
      id: "when",
      de: {
        title: "Wann FORGE sich meldet",
        keywords: "wann benachrichtigung fertig freigabe nötig rückfrage plan zur freigabe fehler in der session automatisch fortgesetzt claude braucht dich",
        body: [
          {
            head: ["Anlass", "Meldung", "Ton"],
            rows: [
              ["Der Auftrag ist fertig", "**Claude ist fertig**", "Fertig"],
              ["Die KI braucht eine Erlaubnis", "**Freigabe nötig**", "Freigabe"],
              ["Die KI fragt etwas", "**Rückfrage von Claude**", "Freigabe"],
              ["Ein Plan ist fertig", "**Plan zur Freigabe**", "Freigabe"],
              ["Die KI meldet sich selbst", "**Claude meldet sich** oder **Claude braucht dich**", "Freigabe"],
              ["Ein Durchlauf bricht mit einem Fehler ab", "**Fehler in der Session**", "Fehler"],
              ["FORGE macht nach einem Nutzungslimit weiter", "**Automatisch fortgesetzt**", "keiner"],
            ],
          },
          "Führt Codex oder Antigravity die Session, steht dessen Name in der Meldung. „Fertig“ kommt erst, wenn auch Hintergrundaufgaben und gestartete Agenten durch sind. Stoppst du selbst, meldet FORGE nichts.",
        ],
      },
      en: {
        title: "When FORGE notifies you",
        keywords: "when notification done approval needed question plan awaiting approval error in the session resumed automatically claude needs you",
        body: [
          {
            head: ["Occasion", "Notification", "Sound"],
            rows: [
              ["The job is done", "**Claude is done**", "Done"],
              ["The AI needs permission", "**Approval needed**", "Approval"],
              ["The AI asks something", "**Question from Claude**", "Approval"],
              ["A plan is ready", "**Plan awaiting approval**", "Approval"],
              ["The AI contacts you by itself", "**Message from Claude** or **Claude needs you**", "Approval"],
              ["A run ends with an error", "**Error in the session**", "Error"],
              ["FORGE continues after a usage limit", "**Resumed automatically**", "none"],
            ],
          },
          "If Codex or Antigravity leads the session, the notification carries its name. \"Done\" only comes once background tasks and started agents are finished too. If you stop the work yourself, FORGE does not notify you.",
        ],
      },
    },
    {
      id: "desktop",
      de: {
        title: "Meldungen des Systems",
        keywords: "windows-benachrichtigungen mitteilungen desktop einschalten ausschalten push popup nerven stummschalten klick öffnet session hintergrund",
        body: [
          "Du schaltest sie unter **Einstellungen > Hinweise und Töne** ein und aus. Der Schalter heißt je nach System **Windows-Benachrichtigungen**, **Mitteilungen** (macOS) oder **Desktop-Benachrichtigungen** (Linux). Er ist standardmäßig an.",
          "Die Meldung nennt Projekt und Session und erscheint auch, wenn FORGE im Hintergrund ist. Ein Klick darauf öffnet die Session.",
        ],
      },
      en: {
        title: "System notifications",
        keywords: "windows notifications macos desktop turn on turn off push popup annoying mute click opens session background",
        body: [
          "You turn them on and off under **Settings > Notices and sounds**. Depending on the system the switch is called **Windows notifications**, **Notifications** (macOS) or **Desktop notifications** (Linux). It is on by default.",
          "The notification names project and session and also appears when FORGE is in the background. A click on it opens the session.",
        ],
      },
    },
    {
      id: "sounds",
      de: {
        title: "Töne",
        keywords: "ton ausschalten stumm lautlos klick geräusche leise signalton audio töne der oberfläche nerven anhören",
        body: [
          {
            head: ["Einstellung", "Was du hörst", "Standard"],
            rows: [
              ["**Töne**", "ein Signal für Fertig, Freigabe und Fehler. Mit den Lautsprecher-Knöpfen hörst du jedes an.", "an"],
              ["**Töne der Oberfläche**", "leise Klicks beim Wechseln von Ansichten und Reitern, beim Ein- und Ausklappen und beim Senden", "an"],
            ],
          },
          "Beide stehen unter **Einstellungen > Hinweise und Töne** und lassen sich einzeln ausschalten. Schneller geht es mit [[Strg+K]] und „Töne“.",
        ],
      },
      en: {
        title: "Sounds",
        keywords: "turn off sound mute silent click noises quiet beep audio interface sounds annoying listen",
        body: [
          {
            head: ["Setting", "What you hear", "Default"],
            rows: [
              ["**Sounds**", "a signal for done, approval and error. The speaker buttons play each one.", "on"],
              ["**Interface sounds**", "quiet ticks when switching views and tabs, folding panels and sending", "on"],
            ],
          },
          "Both are under **Settings > Notices and sounds** and can be turned off separately. [[Ctrl+K]] and \"sounds\" is faster.",
        ],
      },
    },
    {
      id: "missing",
      de: {
        title: "Es kommt keine Meldung",
        keywords: "benachrichtigung funktioniert nicht keine meldung kommt nicht erscheint nicht fokus nicht stören ton geht nicht kein ton",
        body: [
          {
            list: [
              "Prüf den Schalter unter **Einstellungen > Hinweise und Töne**.",
              "Prüf in deinem Betriebssystem, ob FORGE Meldungen zeigen darf und ob „Nicht stören“ oder ein Fokus an ist.",
              "Drück bei **Töne** auf einen Lautsprecher-Knopf. Hörst du nichts, liegt es an der Tonausgabe des Rechners.",
              "Ist FORGE geschlossen, kommt nichts. Minimieren reicht.",
            ],
          },
        ],
      },
      en: {
        title: "No notification appears",
        keywords: "notification not working no notification does not appear focus do not disturb sound not working no sound",
        body: [
          {
            list: [
              "Check the switch under **Settings > Notices and sounds**.",
              "Check in your operating system whether FORGE may show notifications and whether \"Do not disturb\" or a focus is on.",
              "Press a speaker button next to **Sounds**. If you hear nothing, the cause is the sound output of the computer.",
              "Nothing comes while FORGE is closed. Minimizing it is fine.",
            ],
          },
        ],
      },
    },
    {
      id: "away",
      de: {
        title: "Wenn du nicht am Rechner bist",
        keywords: "handy benachrichtigung unterwegs anrufen lassen smartphone telefon push aufs handy",
        body: [
          {
            list: [
              "Mit der [Remote-Steuerung](remote) liest du die Session in der App deines Anbieters mit und antwortest dort.",
              "Mit dem [Telefon](phone) ruft FORGE dich an, wenn es dich braucht.",
            ],
          },
        ],
      },
      en: {
        title: "When you are away from the computer",
        keywords: "phone notification on the go get called smartphone call push to mobile",
        body: [
          {
            list: [
              "With [remote control](remote) you follow the session in your provider's app and answer there.",
              "With the [phone](phone) FORGE calls you when it needs you.",
            ],
          },
        ],
      },
    },
  ],
});
