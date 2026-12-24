import { definePage } from "../types";

export default definePage({
  de: {
    title: "Installation",
    lead: "FORGE läuft unter Windows, macOS und Linux. Der Installer holt immer die neueste Version.",
    keywords: "installieren herunterladen download setup einrichten install windows mac macos linux ubuntu",
  },
  en: {
    title: "Installation",
    lead: "FORGE runs on Windows, macOS and Linux. The installer always fetches the newest version.",
    keywords: "install download setup windows mac macos linux ubuntu get forge",
  },
  sections: [
    {
      id: "requirements",
      de: {
        title: "Voraussetzungen",
        keywords: "systemanforderungen welche version windows 10 11 macos linux arm x64 intel apple silicon glibc webkitgtk git python node brauche ich requirements abo konto",
        body: [
          "Du brauchst ein Konto bei mindestens einem Anbieter: ein Claude-Abo mit Zugang zu Claude Code, ein ChatGPT-Konto für Codex oder ein Google-Konto für Antigravity. Einen API-Schlüssel brauchst du nicht.",
          {
            head: ["System", "Version", "Bringt FORGE mit", "Muss da sein"],
            rows: [
              ["Windows", "10 oder 11 (x64)", "Node.js, Git, GitHub CLI, Python", "nichts weiter"],
              ["macOS", "13.5 oder neuer, Apple Silicon oder Intel", "Node.js, GitHub CLI", "`git` und `python3`"],
              ["Linux", "x64 mit glibc 2.35 oder neuer, zum Beispiel Ubuntu 22.04, Debian 12, Fedora 36", "Node.js, GitHub CLI", "`git`, `python3`, WebKitGTK 4.1"],
            ],
          },
          "Fehlt das Programm deines Anbieters, installiert FORGE es über dessen offiziellen Installer. Mehr unter [Anbieter](providers).",
        ],
      },
      en: {
        title: "Requirements",
        keywords: "system requirements which version windows 10 11 macos linux arm x64 intel apple silicon glibc webkitgtk git python node do i need subscription account voraussetzungen",
        body: [
          "You need an account with at least one provider: a Claude subscription with access to Claude Code, a ChatGPT account for Codex or a Google account for Antigravity. You do not need an API key.",
          {
            head: ["System", "Version", "Comes with FORGE", "Must be there"],
            rows: [
              ["Windows", "10 or 11 (x64)", "Node.js, Git, GitHub CLI, Python", "nothing else"],
              ["macOS", "13.5 or later, Apple silicon or Intel", "Node.js, GitHub CLI", "`git` and `python3`"],
              ["Linux", "x64 with glibc 2.35 or later, for example Ubuntu 22.04, Debian 12, Fedora 36", "Node.js, GitHub CLI", "`git`, `python3`, WebKitGTK 4.1"],
            ],
          },
          "If your provider's program is missing, FORGE installs it with the provider's official installer. More under [Providers](providers).",
        ],
      },
    },
    {
      id: "windows",
      de: {
        title: "Windows",
        keywords: "smartscreen warnung der computer wurde durch windows geschützt trotzdem ausführen weitere informationen unbekannter herausgeber forge-setup.exe exe setup installer admin",
        body: [
          {
            steps: [
              "Lade `FORGE-Setup.exe` von der [Download-Seite](/download) (etwa 5 MB).",
              "Starte die Datei. FORGE Setup sucht die neueste Version auf GitHub und zeigt Größe und Zielordner.",
              "Den Zielordner änderst du mit **Ändern**. Dann klickst du auf **Installieren**.",
              "Setup lädt FORGE herunter (etwa 110 MB), prüft die Signatur und installiert es.",
              "Klick auf **FORGE starten**. Später findest du FORGE im Startmenü.",
            ],
          },
          { note: "Zeigt Windows eine SmartScreen-Warnung, klick auf **Weitere Informationen** und dann auf **Trotzdem ausführen**. Das kann passieren, solange FORGE neu ist." },
          "Ist FORGE schon installiert, bietet Setup **Aktualisieren** oder **Neu installieren** an. Projekte und Einstellungen bleiben dabei erhalten.",
        ],
      },
      en: {
        title: "Windows",
        keywords: "smartscreen warning windows protected your pc run anyway more info unknown publisher forge-setup.exe exe setup installer admin",
        body: [
          {
            steps: [
              "Download `FORGE-Setup.exe` from the [download page](/download) (about 5 MB).",
              "Start the file. FORGE Setup looks up the newest version on GitHub and shows its size and the target folder.",
              "Change the target folder with **Change**. Then click **Install**.",
              "Setup downloads FORGE (about 110 MB), checks the signature and installs it.",
              "Click **Start FORGE**. Later you find FORGE in the Start menu.",
            ],
          },
          { note: "If Windows shows a SmartScreen warning, click **More info** and then **Run anyway**. This can happen while FORGE is new." },
          "If FORGE is already installed, Setup offers **Update** or **Reinstall**. Projects and settings are kept.",
        ],
      },
    },
    {
      id: "macos",
      de: {
        title: "macOS",
        keywords: "mac macbook apple dmg gatekeeper kann nicht geöffnet werden nicht verifizierter entwickler dennoch öffnen quarantäne xattr terminal curl install.sh xcode-select m1 m2 m3 m4",
        body: [
          "Öffne das Terminal und führe aus:",
          { code: "curl -fsSL https://forge.vanturis.de/install.sh | sh" },
          "Das Skript wählt die Version für Apple Silicon oder Intel, prüft ihre SHA-256-Prüfsumme, legt FORGE in **Programme** und startet es. Darfst du dort nicht schreiben, nimmt es `~/Applications`. Läuft FORGE schon, beende es vorher.",
          "Fehlt `git`, installiere die Xcode Command Line Tools. Sie bringen auch `python3` mit:",
          { code: "xcode-select --install" },
          "**Ohne Terminal:** Lade die `.dmg` für deinen Mac von der [Download-Seite](/download), öffne sie und zieh FORGE in **Programme**. Starte es von dort, nur in diesem Ordner kann FORGE sich selbst aktualisieren.",
          { note: "FORGE ist nicht von Apple notarisiert. Bei der `.dmg` blockiert macOS deshalb den ersten Start. Öffne **Systemeinstellungen > Datenschutz & Sicherheit** und klick auf **Dennoch öffnen**, oder führe `xattr -dr com.apple.quarantine /Applications/FORGE.app` aus. Das ist nur einmal nötig. Mit dem Skript passiert es nicht." },
        ],
      },
      en: {
        title: "macOS",
        keywords: "mac macbook apple dmg gatekeeper cannot be opened unidentified developer open anyway quarantine xattr terminal curl install.sh xcode-select m1 m2 m3 m4",
        body: [
          "Open the terminal and run:",
          { code: "curl -fsSL https://forge.vanturis.de/install.sh | sh" },
          "The script picks the version for Apple silicon or Intel, checks its SHA-256 checksum, puts FORGE into **Applications** and starts it. If you may not write there, it uses `~/Applications`. If FORGE is already running, quit it first.",
          "If `git` is missing, install the Xcode Command Line Tools. They also bring `python3`:",
          { code: "xcode-select --install" },
          "**Without the terminal:** download the `.dmg` for your Mac from the [download page](/download), open it and drag FORGE into **Applications**. Start it from there, FORGE can only update itself in this folder.",
          { note: "FORGE is not notarized by Apple, so macOS blocks the first start of the `.dmg` version. Open **System Settings > Privacy & Security** and click **Open Anyway**, or run `xattr -dr com.apple.quarantine /Applications/FORGE.app`. You need this only once. It does not happen with the script." },
        ],
      },
    },
    {
      id: "linux",
      de: {
        title: "Linux",
        keywords: "ubuntu debian fedora arch mint appimage deb apt fuse libfuse2 webkit2gtk curl install.sh startet langsam startet nicht paket wayland",
        body: [
          "Führe im Terminal aus:",
          { code: "curl -fsSL https://forge.vanturis.de/install.sh | sh" },
          "Das Skript lädt das AppImage, prüft seine SHA-256-Prüfsumme und legt es als `~/.local/bin/forge` ab, mit Eintrag im Anwendungsmenü. Root-Rechte braucht es nicht.",
          "Du kannst die Datei auch selbst von der [Download-Seite](/download) laden:",
          {
            head: ["Datei", "Für", "Installieren", "Updates"],
            rows: [
              ["`.AppImage`", "jede Distribution", "`chmod +x` auf die Datei, dann starten", "FORGE aktualisiert sich selbst"],
              ["`.deb`", "Debian, Ubuntu und Ableger", "`sudo apt install ./FORGE_<Version>_linux-x64.deb`", "FORGE meldet neue Versionen, installieren musst du sie selbst"],
            ],
          },
          { note: "AppImages brauchen FUSE 2. Ohne startet FORGE auch, aber langsamer. Unter Ubuntu: `sudo apt install libfuse2t64`, in älteren Versionen `libfuse2`." },
        ],
      },
      en: {
        title: "Linux",
        keywords: "ubuntu debian fedora arch mint appimage deb apt fuse libfuse2 webkit2gtk curl install.sh starts slowly does not start package wayland",
        body: [
          "Run in the terminal:",
          { code: "curl -fsSL https://forge.vanturis.de/install.sh | sh" },
          "The script downloads the AppImage, checks its SHA-256 checksum and stores it as `~/.local/bin/forge` with an entry in the application menu. It does not need root.",
          "You can also download the file yourself from the [download page](/download):",
          {
            head: ["File", "For", "Install", "Updates"],
            rows: [
              ["`.AppImage`", "any distribution", "`chmod +x` on the file, then start it", "FORGE updates itself"],
              ["`.deb`", "Debian, Ubuntu and derivatives", "`sudo apt install ./FORGE_<version>_linux-x64.deb`", "FORGE tells you about new versions, you install them yourself"],
            ],
          },
          { note: "AppImages need FUSE 2. FORGE starts without it too, only more slowly. On Ubuntu: `sudo apt install libfuse2t64`, on older versions `libfuse2`." },
        ],
      },
    },
    {
      id: "options",
      de: {
        title: "Bestimmte Version oder anderer Ordner",
        keywords: "ältere version downgrade FORGE_VERSION FORGE_INSTALL_DIR umgebungsvariable release github welche datei update zip runtime",
        body: [
          "Unter macOS und Linux nimmt das Skript zwei Variablen an:",
          {
            head: ["Variable", "Wirkung"],
            rows: [
              ["`FORGE_VERSION`", "installiert diese Version statt der neuesten"],
              ["`FORGE_INSTALL_DIR`", "installiert in diesen Ordner"],
            ],
          },
          { code: "curl -fsSL https://forge.vanturis.de/install.sh | FORGE_INSTALL_DIR=\"$HOME/apps\" sh" },
          "Alle Dateien liegen auch bei den [Releases auf GitHub](https://github.com/vanturis/forge/releases). Für eine neue Installation passen `-setup.exe`, `.dmg`, `.AppImage` und `.deb`. Dateien mit `_update_` im Namen sind nur für vorhandene Installationen.",
        ],
      },
      en: {
        title: "A certain version or another folder",
        keywords: "older version downgrade FORGE_VERSION FORGE_INSTALL_DIR environment variable release github which file update zip runtime",
        body: [
          "On macOS and Linux the script accepts two variables:",
          {
            head: ["Variable", "Effect"],
            rows: [
              ["`FORGE_VERSION`", "installs this version instead of the newest"],
              ["`FORGE_INSTALL_DIR`", "installs into this folder"],
            ],
          },
          { code: "curl -fsSL https://forge.vanturis.de/install.sh | FORGE_INSTALL_DIR=\"$HOME/apps\" sh" },
          "All files are also in the [releases on GitHub](https://github.com/vanturis/forge/releases). For a new installation use `-setup.exe`, `.dmg`, `.AppImage` or `.deb`. Files with `_update_` in their name are only for existing installations.",
        ],
      },
    },
    {
      id: "data-folder",
      de: {
        title: "Wo FORGE deine Daten ablegt",
        keywords: "datenordner speicherort appdata ordner chatverlauf datenbank wo liegen verläufe einstellungen pfad umziehen neuer pc FORGE_DATA_DIR",
        body: [
          "Projektliste, Chatverläufe und Einstellungen liegen auf deinem Rechner:",
          {
            head: ["System", "Ordner"],
            rows: [
              ["Windows", "`%APPDATA%\\forge`"],
              ["macOS", "`~/Library/Application Support/forge`"],
              ["Linux", "`~/.config/forge` oder `$XDG_CONFIG_HOME/forge`"],
            ],
          },
          "Den genauen Pfad zeigt **Einstellungen > Diagnose** unter **Datenordner**. Deine Projekte selbst bleiben in ihren eigenen Ordnern. Zum Umziehen auf einen anderen Rechner siehe [Synchronisierung](sync) und [Backup](backup).",
        ],
      },
      en: {
        title: "Where FORGE keeps your data",
        keywords: "data folder location appdata chat history database where are transcripts settings path move new pc FORGE_DATA_DIR",
        body: [
          "The project list, chat transcripts and settings are on your computer:",
          {
            head: ["System", "Folder"],
            rows: [
              ["Windows", "`%APPDATA%\\forge`"],
              ["macOS", "`~/Library/Application Support/forge`"],
              ["Linux", "`~/.config/forge` or `$XDG_CONFIG_HOME/forge`"],
            ],
          },
          "**Settings > Diagnostics** shows the exact path under **Data folder**. Your projects themselves stay in their own folders. To move to another computer see [Sync](sync) and [Backup](backup).",
        ],
      },
    },
    {
      id: "uninstall",
      de: {
        title: "Deinstallieren",
        keywords: "deinstallation entfernen löschen loswerden uninstall remove programme und features komplett löschen",
        body: [
          {
            head: ["System", "So geht es"],
            rows: [
              ["Windows", "**Einstellungen > Apps** in Windows öffnen, FORGE suchen und deinstallieren"],
              ["macOS", "FORGE beenden und die App aus **Programme** in den Papierkorb legen"],
              ["Linux, Skript", "`~/.local/bin/forge` und `~/.local/share/applications/forge.desktop` löschen"],
              ["Linux, deb", "das Paket über deine Paketverwaltung entfernen"],
            ],
          },
          "Willst du auch die Chatverläufe und Einstellungen loswerden, lösche danach den [Datenordner](installation#data-folder).",
          { note: "Schalte vorher die Nutzungsstatistik unter **Einstellungen > Über FORGE** aus, wenn die gesendeten Daten beim Dienst gelöscht werden sollen. Siehe [Datenschutz](privacy)." },
          { warn: "Mit dem Datenordner sind alle Chatverläufe von FORGE weg. Ein [Backup](backup) enthält sie nicht." },
        ],
      },
      en: {
        title: "Uninstall",
        keywords: "uninstall remove delete get rid of apps and features completely deinstallieren",
        body: [
          {
            head: ["System", "How"],
            rows: [
              ["Windows", "open **Settings > Apps** in Windows, find FORGE and uninstall it"],
              ["macOS", "quit FORGE and move the app from **Applications** to the trash"],
              ["Linux, script", "delete `~/.local/bin/forge` and `~/.local/share/applications/forge.desktop`"],
              ["Linux, deb", "remove the package with your package manager"],
            ],
          },
          "To get rid of the chat transcripts and settings too, delete the [data folder](installation#data-folder) afterwards.",
          { note: "Turn off the usage statistics under **Settings > About FORGE** first if the sent data should be deleted at the service. See [Privacy](privacy)." },
          { warn: "Deleting the data folder removes all chat transcripts of FORGE. A [backup](backup) does not contain them." },
        ],
      },
    },
  ],
});
