import { definePage } from "../types";

export default definePage({
  de: {
    title: "Design",
    lead: "Neun Farbschemata, eigene Farben und ein durchscheinender Fensterhintergrund.",
    keywords: "farben aussehen theme themes dark mode anpassen farbschema",
  },
  en: {
    title: "Design",
    lead: "Nine color schemes, your own colors and a translucent window background.",
    keywords: "colors appearance look theme themes dark mode customize color scheme",
  },
  sections: [
    {
      id: "scheme",
      de: {
        title: "Farbschema wählen",
        keywords: "farbe ändern theme wechseln gruvbox vampire dracula nord tokyo night catppuccin solarized everforest rosé pine rose pine orange weg hell light mode heller modus",
        body: [
          "Öffne **Einstellungen > Design** und klick ein Schema an. Es gilt sofort für alle Fenster von FORGE.",
          "Zur Wahl stehen **FORGE**, **Gruvbox**, **Vampire**, **Nord**, **Tokyo Night**, **Catppuccin**, **Solarized**, **Everforest** und **Rosé Pine**. Alle sind dunkel. Ein helles Schema bringt FORGE nicht mit, du kannst dir aber [ein eigenes](design#own-scheme) anlegen.",
          "Mit [[Strg+K]] und dem Namen eines Schemas wechselst du von überall.",
          { shot: "design", caption: "Einstellungen, Design: Jede Karte zeigt FORGE in den Farben des Schemas." },
        ],
      },
      en: {
        title: "Choose a color scheme",
        keywords: "change color switch theme gruvbox vampire dracula nord tokyo night catppuccin solarized everforest rosé pine rose pine orange light mode bright",
        body: [
          "Open **Settings > Design** and click a scheme. It applies to all FORGE windows right away.",
          "You can choose **FORGE**, **Gruvbox**, **Vampire**, **Nord**, **Tokyo Night**, **Catppuccin**, **Solarized**, **Everforest** and **Rosé Pine**. All of them are dark. FORGE does not come with a light scheme, but you can create [your own](design#own-scheme).",
          "[[Ctrl+K]] and the name of a scheme switches from anywhere.",
          { shot: "design", caption: "Settings, Design: each card shows FORGE in the colors of the scheme." },
        ],
      },
    },
    {
      id: "own-scheme",
      de: {
        title: "Eigenes Schema anlegen",
        keywords: "eigene farben erstellen hex farbwähler akzentfarbe hintergrundfarbe bearbeiten kopieren löschen custom theme",
        body: [
          {
            steps: [
              "Klick unter **Einstellungen > Design** auf **Eigenes Schema**. FORGE nimmt die Farben des aktuellen Schemas als Anfang.",
              "Gib einen Namen ein. Mit **Farben übernehmen von** startest du von einem anderen Schema.",
              "Stell die sieben Farben ein, mit dem Farbwähler oder als Hex-Wert. Das Fenster zeigt sie sofort.",
              "Klick auf **Speichern**. Ohne Speichern gilt wieder das alte Schema.",
            ],
          },
          "Die sieben Farben sind **Hintergrund**, **Flächen**, **Text**, **Akzent**, **Erfolg**, **Warnung** und **Fehler**. Alle übrigen Töne mischt FORGE daraus.",
          "Ein Rechtsklick auf ein Schema bietet **Anwenden** und **Als Vorlage für ein eigenes Schema**, bei eigenen auch **Bearbeiten** und **Löschen**. Bis zu 20 eigene Schemata sind möglich.",
          { warn: "Ein gelöschtes Schema lässt sich nicht zurückholen. War es gewählt, gilt danach das Schema FORGE." },
        ],
      },
      en: {
        title: "Create your own scheme",
        keywords: "own colors create hex color picker accent color background color edit copy delete custom theme",
        body: [
          {
            steps: [
              "Click **Own scheme** under **Settings > Design**. FORGE starts with the colors of the current scheme.",
              "Enter a name. With **Take colors from** you start from another scheme.",
              "Set the seven colors, with the color picker or as a hex value. The window shows them right away.",
              "Click **Save**. Without saving, the old scheme applies again.",
            ],
          },
          "The seven colors are **Background**, **Surfaces**, **Text**, **Accent**, **Success**, **Warning** and **Error**. FORGE mixes all other tones from them.",
          "A right-click on a scheme offers **Apply** and **Use as template for an own scheme**, for your own ones also **Edit** and **Delete**. You can have up to 20 own schemes.",
          { warn: "A deleted scheme cannot be brought back. If it was selected, the FORGE scheme applies afterwards." },
        ],
      },
    },
    {
      id: "transparency",
      de: {
        title: "Transparenz",
        keywords: "durchsichtig durchscheinend deckkraft acrylic glas blur weichzeichnen windows 11 transparenz fehlt einstellung nicht da",
        body: [
          "Unter Windows 11 scheint der Desktop weichgezeichnet durch Fenster, Seitenleiste und Chat. Text, Karten und Knöpfe bleiben deckend. Das gilt auch, wenn du gerade in einem anderen Fenster arbeitest.",
          "Die Stufen unter **Einstellungen > Design > Transparenz** sind **Aus**, **Leicht**, **Mittel** und **Stark**. Voreingestellt ist **Mittel**.",
          { note: "Die Einstellung gibt es ab Windows 11 22H2. Unter Windows 10, macOS und Linux fehlt sie, dort sind die Fenster deckend." },
        ],
      },
      en: {
        title: "Transparency",
        keywords: "transparent see-through translucent opacity acrylic glass blur windows 11 transparency missing setting not there",
        body: [
          "On Windows 11 the desktop shows blurred through the windows, the sidebar and the chat. Text, cards and buttons stay solid. This also applies while you work in another window.",
          "The levels under **Settings > Design > Transparency** are **Off**, **Light**, **Medium** and **Strong**. The default is **Medium**.",
          { note: "The setting exists from Windows 11 22H2. On Windows 10, macOS and Linux it is missing, windows are solid there." },
        ],
      },
    },
    {
      id: "low-power",
      de: {
        title: "Sparmodus",
        keywords: "langsam ruckelt schwacher alter pc leistung cpu akku ressourcen sparen unschärfe animationen ausschalten",
        body: [
          "Läuft FORGE auf einem langsamen Rechner zäh, schalte unter **Einstellungen > Design > Leistung** den **Sparmodus** ein. Unschärfe und Transparenz fallen weg, die Pixel-Bilder stehen still. Alle Funktionen bleiben.",
          "Auf Rechnern mit wenig Arbeitsspeicher, wenigen Prozessorkernen oder ohne Grafikkarte bietet FORGE ihn einmal von selbst an. Er gilt nur für den Rechner, auf dem du ihn einschaltest.",
        ],
      },
      en: {
        title: "Low power mode",
        keywords: "slow lag stutter weak old pc performance cpu battery save resources blur animations turn off",
        body: [
          "If FORGE feels slow on your computer, turn on **Low power mode** under **Settings > Design > Performance**. Blur and transparency go away and the pixel pictures stand still. Everything keeps working.",
          "On computers with little memory, few processor cores or no graphics card FORGE offers it once by itself. It only applies to the computer you turn it on for.",
        ],
      },
    },
    {
      id: "sync",
      de: {
        title: "Auf allen Rechnern gleich",
        keywords: "design synchronisieren übernehmen anderer pc abgleichen farben sync",
        body: [
          "Ist die [Synchronisierung](sync) an, gelten Farbschema, eigene Schemata und Transparenz auch auf deinen anderen Rechnern.",
        ],
      },
      en: {
        title: "The same on all computers",
        keywords: "sync design take over other pc colors",
        body: [
          "If [sync](sync) is on, the color scheme, your own schemes and the transparency also apply on your other computers.",
        ],
      },
    },
  ],
});
