import { definePage } from "../types";

export default definePage({
  de: {
    title: "Vorschau",
    lead: "Die KI öffnet deine Web-App selbst, macht Screenshots, klickt und liest die Konsole. Du siehst Bilder von vorher und nachher.",
    keywords: "vorschau screenshot web app browser ansehen ui prüfen",
  },
  en: {
    title: "Preview",
    lead: "The AI opens your web app itself, takes screenshots, clicks and reads the console. You see images from before and after.",
    keywords: "preview screenshot web app browser view check ui",
  },
  sections: [
    {
      id: "use",
      de: {
        title: "Die KI die Web-App prüfen lassen",
        keywords: "ki soll seite ansehen screenshot machen lassen ui testen browser automatisch klicken formular testen playwright brauche ich",
        body: [
          {
            steps: [
              "Starte den [Dev-Server](dev-tools), oder lass die KI ihn starten.",
              "Bitte die KI, das Ergebnis in der Vorschau zu prüfen.",
            ],
          },
          { code: "Bau den Preisumschalter ein und prüf ihn in der Vorschau, auch bei 390 Pixel Breite." },
          "Die Screenshots erscheinen im Chat. Einzurichten ist nichts, und in deinem Projekt muss kein Testwerkzeug installiert sein. Das geht mit Claude Code, Codex und Antigravity.",
        ],
      },
      en: {
        title: "Let the AI check the web app",
        keywords: "ai look at page take screenshot test ui browser click automatically test form do i need playwright",
        body: [
          {
            steps: [
              "Start the [dev server](dev-tools), or let the AI start it.",
              "Ask the AI to check the result in the preview.",
            ],
          },
          { code: "Add the price switch and check it in the preview, also at a width of 390 pixels." },
          "The screenshots appear in the chat. There is nothing to set up, and your project needs no test tool installed. This works with Claude Code, Codex and Antigravity.",
        ],
      },
    },
    {
      id: "tools",
      de: {
        title: "Was die Vorschau kann",
        keywords: "preview_screenshot preview_console preview_interact konsole fehler javascript klicken tippen warten ganze seite mobile ansicht breite",
        body: [
          {
            head: ["Werkzeug", "Wirkung"],
            rows: [
              ["`preview_screenshot`", "Bild der Seite, auf Wunsch in anderer Fenstergröße oder als ganze Seite."],
              ["`preview_console`", "Meldungen der Konsole, unbehandelte Ausnahmen und fehlgeschlagene Anfragen."],
              ["`preview_interact`", "Klickt, tippt, drückt Tasten und wartet auf Elemente, danach ein Screenshot."],
            ],
          },
          "Du musst die Namen nicht nennen. Die KI wählt das passende Werkzeug selbst.",
        ],
      },
      en: {
        title: "What the preview can do",
        keywords: "preview_screenshot preview_console preview_interact console errors javascript click type wait full page mobile view width",
        body: [
          {
            head: ["Tool", "Effect"],
            rows: [
              ["`preview_screenshot`", "Picture of the page, on request in another window size or as the full page."],
              ["`preview_console`", "Console messages, unhandled exceptions and failed requests."],
              ["`preview_interact`", "Clicks, types, presses keys and waits for elements, then takes a screenshot."],
            ],
          },
          "You do not have to name them. The AI picks the right tool itself.",
        ],
      },
    },
    {
      id: "before-after",
      de: {
        title: "Vorher-Nachher-Bilder",
        keywords: "vorher nachher vergleich ui änderung bilder schieber nebeneinander ausschalten keine sichtbare änderung neu aufnehmen screenshot vergleich",
        body: [
          "Ändert die KI Dateien der Oberfläche, während der Dev-Server läuft, zeigt der Chat danach die Karte **Vorher und nachher**. Du wechselst zwischen **Nebeneinander** und **Schieber**.",
          "Als Oberfläche zählen `.tsx`, `.jsx`, `.vue`, `.svelte`, `.astro`, `.html`, `.css`, `.scss`, `.sass` und `.less`. FORGE nimmt die Seite auf, die die KI zuletzt in der Vorschau hatte, sonst die Startadresse des Dev-Servers.",
          {
            list: [
              "**Neu aufnehmen** macht das Nachher-Bild noch einmal.",
              "**Keine sichtbare Änderung auf dieser Seite** heißt: Die Änderung liegt auf einer anderen Seite, weiter unten oder erscheint erst nach einer Eingabe.",
              "Die Bilder bleiben auf deinem Rechner, gehen nicht an die KI und werden nach 14 Tagen gelöscht.",
            ],
          },
          "Die Funktion ist standardmäßig an. Ausschalten: **Einstellungen > Sessions > Vorher-Nachher-Bilder bei UI-Änderungen**.",
        ],
      },
      en: {
        title: "Before and after images",
        keywords: "before after compare ui change images slider side by side turn off no visible change retake screenshot comparison",
        body: [
          "If the AI changes interface files while the dev server is running, the chat afterwards shows the card **Before and after**. You switch between **Side by side** and **Slider**.",
          "Interface files are `.tsx`, `.jsx`, `.vue`, `.svelte`, `.astro`, `.html`, `.css`, `.scss`, `.sass` and `.less`. FORGE captures the page the AI last had in the preview, otherwise the start address of the dev server.",
          {
            list: [
              "**Retake** takes the after image again.",
              "**No visible change on this page** means: the change is on another page, further down, or shows only after some input.",
              "The images stay on your computer, are not sent to the AI and are deleted after 14 days.",
            ],
          },
          "The feature is on by default. To turn it off: **Settings > Sessions > Before and after images for UI changes**.",
        ],
      },
    },
    {
      id: "browser",
      de: {
        title: "Welcher Browser und welche Adressen",
        keywords: "kein browser für die vorschau gefunden edge chrome installieren nur localhost 127.0.0.1 internetseite öffnen geht nicht login bleibt angemeldet cookies",
        body: [
          "FORGE nutzt den Browser, der auf deinem Rechner ist, in einem unsichtbaren Fenster: zuerst Microsoft Edge, dann Google Chrome. Unter macOS und Linux gehen auch Chromium und Brave. Dein eigenes Browserprofil fasst FORGE nicht an.",
          "Jedes Projekt hat ein eigenes Profil für die Vorschau. Meldet sich die KI in deiner App an, bleibt sie dort auch beim nächsten Mal angemeldet.",
          "Die Vorschau öffnet nur Adressen auf diesem Rechner: `localhost`, `127.0.0.1` und `::1`. Seiten im Internet lehnt sie ab.",
          {
            head: ["Meldung", "Lösung"],
            rows: [
              ["Kein Browser für die Vorschau gefunden", "Installiere Microsoft Edge oder Google Chrome."],
              ["Für dieses Projekt läuft kein Dev-Server", "Starte ihn unter **Dev-Tools** oder nenne der KI eine lokale Adresse."],
              ["Der Dev-Server hat noch keine Adresse ausgegeben", "Warte einen Moment, oder nenne der KI die Adresse, zum Beispiel `http://localhost:3000`."],
            ],
          },
        ],
      },
      en: {
        title: "Which browser and which addresses",
        keywords: "no browser found for the preview install edge chrome only localhost 127.0.0.1 cannot open website login stays signed in cookies",
        body: [
          "FORGE uses the browser on your computer in an invisible window: Microsoft Edge first, then Google Chrome. On macOS and Linux, Chromium and Brave work too. FORGE does not touch your own browser profile.",
          "Every project has its own profile for the preview. If the AI signs in to your app, it stays signed in the next time.",
          "The preview only opens addresses on this computer: `localhost`, `127.0.0.1` and `::1`. It refuses pages on the internet.",
          {
            head: ["Message", "Solution"],
            rows: [
              ["No browser found for the preview", "Install Microsoft Edge or Google Chrome."],
              ["No dev server is running for this project", "Start it under **Dev tools** or give the AI a local address."],
              ["The dev server has not printed an address yet", "Wait a moment, or tell the AI the address, for example `http://localhost:3000`."],
            ],
          },
        ],
      },
    },
  ],
});
