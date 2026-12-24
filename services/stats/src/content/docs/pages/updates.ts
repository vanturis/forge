import { definePage } from "../types";

export default definePage({
  de: {
    title: "Updates",
    lead: "FORGE hält sich selbst und die Programme deiner Anbieter aktuell.",
    keywords: "aktualisieren neue version update upgrade changelog",
  },
  en: {
    title: "Updates",
    lead: "FORGE keeps itself and your providers' programs up to date.",
    keywords: "update new version upgrade changelog",
  },
  sections: [
    {
      id: "install",
      de: {
        title: "FORGE aktualisieren",
        keywords: "update installieren jetzt aktualisieren neustart sessions gehen verloren weiterarbeiten nach neustart signatur changelog was ist neu größe",
        body: [
          "FORGE sucht kurz nach dem Start und danach alle 30 Minuten auf GitHub nach einer neuen Version. Gibt es eine, öffnet sich ein Fenster mit den Änderungen.",
          {
            steps: [
              "Lies die Änderungen. Die Zusammenfassung schreibt die KI, dafür muss ein Anbieter angemeldet sein.",
              "Klick auf **Jetzt aktualisieren**. Mit **Später** bleibt unten in der Navigation eine Karte mit dem Knopf **Installieren**.",
              "FORGE lädt das Update, prüft die Signatur, schließt sich kurz und startet von selbst neu.",
            ],
          },
          "Offene Sessions bleiben offen. Arbeitet gerade eine, hält sie für den Neustart an und macht danach von selbst weiter.",
          "Alle Versionen mit ihren Änderungen stehen auch auf der Seite [Neuigkeiten](/changelog).",
        ],
      },
      en: {
        title: "Update FORGE",
        keywords: "install update now restart lose sessions continue after restart signature changelog what is new size",
        body: [
          "FORGE looks for a new version on GitHub shortly after the start and then every 30 minutes. If there is one, a window opens with the changes.",
          {
            steps: [
              "Read the changes. The AI writes the summary, for that a provider has to be signed in.",
              "Click **Update now**. With **Later** a card with the button **Install** stays at the bottom of the navigation.",
              "FORGE downloads the update, checks the signature, closes briefly and restarts by itself.",
            ],
          },
          "Open sessions stay open. If one is working, it pauses for the restart and then continues by itself.",
          "All versions with their changes are also on the [News](/changelog) page.",
        ],
      },
    },
    {
      id: "settings",
      de: {
        title: "Selbst nach Updates suchen",
        keywords: "automatische updates ausschalten abschalten manuell prüfen version anzeigen welche version habe ich jetzt prüfen",
        body: [
          "Unter **Einstellungen > Updates** siehst du deine Version.",
          {
            head: ["Einstellung", "Wirkung"],
            rows: [
              ["**Jetzt prüfen**", "sucht sofort nach einer neuen Version"],
              ["**Automatisch nach Updates suchen**", "beim Start und alle 30 Minuten. Standardmäßig an."],
            ],
          },
          "Mit [[Strg+K]] und **Nach Updates suchen** geht es auch von überall.",
          { note: "Hast du FORGE unter Linux als `.deb` installiert, meldet es neue Versionen nur. Du installierst sie auf demselben Weg wie beim ersten Mal, siehe [Installation](installation)." },
        ],
      },
      en: {
        title: "Check for updates yourself",
        keywords: "automatic updates turn off disable check manually show version which version do i have check now",
        body: [
          "**Settings > Updates** shows your version.",
          {
            head: ["Setting", "Effect"],
            rows: [
              ["**Check now**", "looks for a new version right away"],
              ["**Check for updates automatically**", "at startup and every 30 minutes. On by default."],
            ],
          },
          "[[Ctrl+K]] and **Check for updates** works from anywhere.",
          { note: "If you installed FORGE on Linux as a `.deb`, it only tells you about new versions. You install them the same way as the first time, see [Installation](installation)." },
        ],
      },
    },
    {
      id: "ai-programs",
      de: {
        title: "Updates der KI-Programme beim Start",
        keywords: "ki-programme werden aktualisiert claude code update codex update antigravity update start dauert lange hängt ein update ist fehlgeschlagen ohne update weiter überspringen startet nicht",
        body: [
          "Beim Start prüft FORGE Claude Code, Codex und Antigravity, soweit sie installiert sind, und aktualisiert sie. Ein Bildschirm zeigt für jedes Programm den Stand. Danach öffnet sich FORGE von selbst.",
          {
            head: ["Anzeige", "Was du tun kannst"],
            rows: [
              ["**Nicht geprüft**", "Nichts. Der Hersteller hat nicht geantwortet, die installierte Version bleibt."],
              ["Das dauert länger als üblich", "Nach einer Minute erscheint **Ohne Update weiter**. Das Update läuft im Hintergrund zu Ende."],
              ["**Ein Update ist fehlgeschlagen**", "**Erneut versuchen** oder **Ohne Update weiter**."],
            ],
          },
          { note: "Schlägt ein Update immer wieder fehl, zeigt der Pfad des Programms vielleicht auf eine Fassung, die etwas anderes installiert hat, zum Beispiel npm oder Homebrew. Den Pfad findest du unter **Einstellungen > Anbieter**." },
        ],
      },
      en: {
        title: "Updates of the AI programs at startup",
        keywords: "updating the ai programs claude code update codex update antigravity update start takes long hangs an update failed go on without update skip does not start",
        body: [
          "At startup FORGE checks Claude Code, Codex and Antigravity, as far as they are installed, and updates them. A screen shows the state of each program. Then FORGE opens by itself.",
          {
            head: ["Shown", "What you can do"],
            rows: [
              ["**Not checked**", "Nothing. The vendor did not answer, the installed version stays."],
              ["This takes longer than usual", "After one minute **Go on without update** appears. The update finishes in the background."],
              ["**An update failed**", "**Try again** or **Go on without update**."],
            ],
          },
          { note: "If an update keeps failing, the program's path may point to a copy installed by something else, for example npm or Homebrew. You find the path under **Settings > Providers**." },
        ],
      },
    },
    {
      id: "dev-channel",
      de: {
        title: "Entwicklungsversion",
        keywords: "dev kanal beta vorabversion prerelease nightly testversion branch dev stabil zurück wechseln schalter fehlt",
        body: [
          "Mit **Einstellungen > Updates > Entwicklungsversion** bekommt FORGE Vorabversionen aus dem Branch `dev`. Sie sind ungetestet und ohne Code-Signatur und tragen `-dev` in der Version.",
          "Den Schalter sieht nur, wer mit GitHub angemeldet ist und Schreibrechte am Repository von FORGE hat. Schaltest du ihn aus, bietet FORGE wieder die neueste stabile Version an.",
        ],
      },
      en: {
        title: "Development build",
        keywords: "dev channel beta prerelease nightly test version branch dev stable switch back toggle missing",
        body: [
          "With **Settings > Updates > Development build** FORGE gets pre-releases from the `dev` branch. They are untested and without code signature and carry `-dev` in the version.",
          "Only people who are signed in to GitHub and may write to the FORGE repository see the switch. When you turn it off, FORGE offers the newest stable version again.",
        ],
      },
    },
    {
      id: "repair",
      de: {
        title: "Unvollständige Installation reparieren",
        keywords: "forge ist nicht vollständig installiert reparieren node git gh python fehlt vollständig installieren setup.exe auswählen antivirus kaputt",
        body: [
          "Unter Windows prüft FORGE, ob die mitgelieferten Programme Node.js, Git, GitHub CLI und Python da sind und zur Version passen. Fehlt etwas, steht oben **FORGE ist nicht vollständig installiert.**",
          "Klick auf **Vollständig installieren**. Unter **Einstellungen > Updates > Installation** siehst du den Stand und kannst neu prüfen. Hast du den Installer schon geladen, wählst du ihn mit **Heruntergeladene setup.exe auswählen** aus.",
          "Projekte und Einstellungen bleiben erhalten.",
        ],
      },
      en: {
        title: "Repair an incomplete installation",
        keywords: "forge is not completely installed repair node git gh python missing install completely select setup.exe antivirus broken",
        body: [
          "On Windows FORGE checks whether the bundled programs Node.js, Git, GitHub CLI and Python are present and match the version. If something is missing, a notice at the top says **FORGE is not completely installed.**",
          "Click **Install completely**. **Settings > Updates > Installation** shows the state and lets you check again. If you already downloaded the installer, select it with **Choose downloaded setup.exe**.",
          "Projects and settings are kept.",
        ],
      },
    },
  ],
});
