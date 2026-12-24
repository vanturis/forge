import { definePage } from "../types";

export default definePage({
  de: {
    title: "Dateien",
    lead: "Im Reiter Dateien siehst du die Dateien des Projekts an und durchsuchst sie, auch Bilder, PDFs, Audio und Video.",
    keywords: "dateien datei explorer dateibaum code ansehen viewer",
  },
  en: {
    title: "Files",
    lead: "In the Files tab you view and search the files of the project, including images, PDFs, audio and video.",
    keywords: "files file explorer file tree view code viewer",
  },
  sections: [
    {
      id: "open",
      de: {
        title: "Dateien öffnen",
        keywords: "datei öffnen dateibaum seitenleiste rechts ordner aufklappen datei anzeigen zeile springen",
        body: [
          "Öffne im Projekt den Reiter **Dateien**. Links steht der Ordnerbaum, rechts der Inhalt der gewählten Datei mit Syntaxfarben.",
          "Neben dem Chat zeigt die rechte Seitenleiste unter **Dateien** denselben Baum. Dort stehen zusätzlich die Änderungen: ein Buchstabe hinter jeder geänderten Datei und die Zahl der geänderten Dateien. Ein Klick öffnet die Datei im Reiter **Dateien**.",
          "Dateipfade in Antworten der KI kannst du anklicken. FORGE öffnet die Datei an der genannten Zeile.",
        ],
      },
      en: {
        title: "Open files",
        keywords: "open file tree right sidebar expand folder show file jump to line",
        body: [
          "Open the **Files** tab in the project. The folder tree is on the left, the content of the chosen file with syntax colors on the right.",
          "Next to the chat, the right sidebar shows the same tree under **Files**. It also marks changes: a letter after every changed file and the number of changed files. A click opens the file in the **Files** tab.",
          "File paths in the AI's answers can be clicked. FORGE opens the file at the line that was named.",
        ],
      },
    },
    {
      id: "edit",
      de: {
        title: "Dateien bearbeiten",
        keywords: "datei bearbeiten ändern speichern editor schreibgeschützt nur lesen kann nicht tippen edit save read only",
        body: [
          "Der Reiter **Dateien** zeigt Dateien nur an. Bearbeiten kannst du sie dort nicht.",
          {
            list: [
              "Bitte die KI um die Änderung, mit dem Pfad der Datei in der Nachricht.",
              "Oder öffne den Ordner mit **Im Explorer zeigen** (unter macOS im Finder) und bearbeite die Datei in deinem eigenen Editor. FORGE zeigt die Änderung danach im Bereich [Git](git).",
            ],
          },
          "Eigene Editoren hat FORGE für Regeln (`CLAUDE.md`, `AGENTS.md`), [Projektwissen](knowledge) und die [Test-.env](dev-tools).",
        ],
      },
      en: {
        title: "Edit files",
        keywords: "edit file change save editor read only cannot type bearbeiten speichern",
        body: [
          "The **Files** tab only displays files. You cannot edit them there.",
          {
            list: [
              "Ask the AI for the change, with the path of the file in your message.",
              "Or open the folder with **Show in Explorer** (Finder on macOS) and edit the file in your own editor. FORGE then shows the change in the [Git](git) area.",
            ],
          },
          "FORGE has its own editors for rules (`CLAUDE.md`, `AGENTS.md`), [project knowledge](knowledge) and the [test .env](dev-tools).",
        ],
      },
    },
    {
      id: "find-files",
      de: {
        title: "Datei nach Name suchen",
        keywords: "dateisuche datei finden dateiname pfad suchen strg f strg umschalt f datei nicht gefunden node_modules",
        body: [
          "Tippe in das Feld **Dateiname oder Pfad suchen** über dem Baum. FORGE durchsucht das ganze Projekt. Dateien, deren Name passt, stehen vor solchen, bei denen nur der Ordner passt.",
          {
            head: ["Taste", "Wirkung"],
            rows: [
              ["[[Strg+Umschalt+F]]", "Springt im Reiter **Dateien** in das Suchfeld."],
              ["[[Pfeil runter]] und [[Pfeil hoch]]", "Wählen einen Treffer."],
              ["[[Enter]]", "Öffnet ihn."],
              ["[[Esc]]", "Leert die Suche."],
            ],
          },
          "Nicht durchsucht werden erzeugte und installierte Ordner wie `node_modules`, `dist`, `build` und `target` sowie Ordner, die mit einem Punkt beginnen. Ausgenommen sind `.github`, `.claude`, `.forge` und `.vscode`. Im Baum kannst du sie trotzdem öffnen, bis auf den Ordner `.git`.",
          "Auch die [Suche](search) von FORGE findet Dateien des geöffneten Projekts.",
        ],
      },
      en: {
        title: "Find a file by name",
        keywords: "file search find file name path ctrl f ctrl shift f file not found node_modules",
        body: [
          "Type into the field **Find by name or path** above the tree. FORGE searches the whole project. Files whose name matches come before those where only the folder matches.",
          {
            head: ["Key", "Effect"],
            rows: [
              ["[[Ctrl+Shift+F]]", "Jumps to the search field in the **Files** tab."],
              ["[[Arrow down]] and [[Arrow up]]", "Choose a match."],
              ["[[Enter]]", "Opens it."],
              ["[[Esc]]", "Clears the search."],
            ],
          },
          "Generated and installed folders such as `node_modules`, `dist`, `build` and `target` are not searched, nor are folders that start with a dot. The exceptions are `.github`, `.claude`, `.forge` and `.vscode`. You can still open them in the tree, except for the `.git` folder.",
          "FORGE's [search](search) also finds files of the open project.",
        ],
      },
    },
    {
      id: "find-text",
      de: {
        title: "Text in einer Datei suchen und ersetzen",
        keywords: "in datei suchen text finden strg f ersetzen alle ersetzen regex regulärer ausdruck groß kleinschreibung ganze wörter replace",
        body: [
          "Öffne eine Datei und drücke [[Strg+F]], oder klicke auf die Lupe über der Datei. Die Leiste zeigt, der wievielte Treffer gerade markiert ist.",
          {
            list: [
              "[[Enter]] springt zum nächsten, [[Umschalt+Enter]] zum vorigen Treffer, [[Esc]] schließt die Leiste.",
              "Die Schalter **Groß- und Kleinschreibung beachten**, **Nur ganze Wörter** und **Regulärer Ausdruck** grenzen die Suche ein.",
            ],
          },
          "In den Editoren von FORGE, zum Beispiel für Regeln und Projektwissen, hat dieselbe Leiste auch **Ersetzen** und **Alle ersetzen**. Im Reiter **Dateien** fehlen sie, weil er Dateien nur anzeigt.",
        ],
      },
      en: {
        title: "Find and replace text in a file",
        keywords: "find in file search text ctrl f replace replace all regex regular expression match case whole words",
        body: [
          "Open a file and press [[Ctrl+F]], or click the magnifier above the file. The bar shows which match is currently marked.",
          {
            list: [
              "[[Enter]] goes to the next match, [[Shift+Enter]] to the previous one, [[Esc]] closes the bar.",
              "The switches **Match case**, **Whole words only** and **Regular expression** narrow the search.",
            ],
          },
          "In FORGE's editors, for example for rules and project knowledge, the same bar also has **Replace** and **Replace all**. The **Files** tab does not have them because it only displays files.",
        ],
      },
    },
    {
      id: "preview",
      de: {
        title: "Bilder, PDF, Audio und Video ansehen",
        keywords: "vorschau bild png jpg svg pdf mp3 mp4 video audio abspielen binärdatei keine vorschau datei zu groß",
        body: [
          {
            head: ["Art", "Formate"],
            rows: [
              ["Bilder", "PNG, JPG, GIF, WebP, AVIF, BMP, ICO, SVG"],
              ["Dokumente", "PDF"],
              ["Audio", "MP3, WAV, OGG, OPUS, M4A, AAC, FLAC"],
              ["Video", "MP4, M4V, WebM, OGV, MOV"],
            ],
          },
          "Ein Klick auf ein Bild wechselt zwischen **Eingepasst** und **Originalgröße**. Bei SVG-Dateien schaltest du über der Datei zwischen **Vorschau** und **Code** um.",
          "Textdateien zeigt FORGE bis 512 KB, längere sind gekürzt. Bilder, Audio, Video und PDFs gehen bis 200 MB. Für andere Binärdateien gibt es keine Vorschau, nur den Knopf zum Öffnen des Ordners.",
        ],
      },
      en: {
        title: "View images, PDF, audio and video",
        keywords: "preview image png jpg svg pdf mp3 mp4 video audio play binary file no preview file too large",
        body: [
          {
            head: ["Kind", "Formats"],
            rows: [
              ["Images", "PNG, JPG, GIF, WebP, AVIF, BMP, ICO, SVG"],
              ["Documents", "PDF"],
              ["Audio", "MP3, WAV, OGG, OPUS, M4A, AAC, FLAC"],
              ["Video", "MP4, M4V, WebM, OGV, MOV"],
            ],
          },
          "A click on an image switches between **Fit to view** and **Actual size**. For SVG files you switch between **Preview** and **Code** above the file.",
          "FORGE shows text files up to 512 KB, longer ones are truncated. Images, audio, video and PDFs work up to 200 MB. Other binary files have no preview, only the button that opens the folder.",
        ],
      },
    },
    {
      id: "explorer",
      de: {
        title: "Im Explorer oder Finder öffnen",
        keywords: "explorer finder dateimanager ordner öffnen pfad kopieren rechtsklick datei zeigen",
        body: [
          "Das Ordnersymbol über einer Datei zeigt sie im Explorer, unter macOS im Finder, unter Linux im Dateimanager.",
          "Ein Rechtsklick auf eine Datei in der rechten Seitenleiste oder in den Suchtreffern bietet **Öffnen**, **Im Explorer zeigen** und **Pfad kopieren**. In der Seitenleiste kommt **Vorlage anwenden** dazu, damit füllst du eine [Prompt-Vorlage](templates) mit dieser Datei.",
        ],
      },
      en: {
        title: "Open in Explorer or Finder",
        keywords: "explorer finder file manager open folder copy path right-click show file",
        body: [
          "The folder icon above a file shows it in Explorer, on macOS in Finder, on Linux in the file manager.",
          "A right-click on a file in the right sidebar or in the search results offers **Open**, **Show in Explorer** and **Copy path**. The sidebar also has **Apply template**, which fills a [prompt template](templates) with this file.",
        ],
      },
    },
  ],
});
