import { definePage } from "../types";

export default definePage({
  de: {
    title: "Probleme lösen",
    lead: "Häufige Fehler mit Ursache und Lösung, dazu die Diagnose und wie du einen Fehler meldest.",
    keywords: "hilfe fehler problem geht nicht funktioniert nicht kaputt support fehlerbehebung",
  },
  en: {
    title: "Troubleshooting",
    lead: "Common problems with cause and solution, plus the diagnostics and how to report a bug.",
    keywords: "help error problem does not work broken support fix hilfe",
  },
  sections: [
    {
      id: "diagnostics",
      de: {
        title: "Zuerst: die Diagnose",
        keywords: "diagnose prüfen was findet forge versionen status programme",
        body: [
          "**Einstellungen > Diagnose** zeigt, was FORGE auf deinem Rechner findet: Git, GitHub CLI, Python, dazu für jeden Anbieter Programm, Version, Anmeldung mit Konto und Abo und was FORGE mit ihm kann. **Neu prüfen** liest alles neu ein.",
          "Steht dort **nicht gefunden** oder **nicht angemeldet**, hilft der passende Abschnitt unten.",
        ],
      },
      en: {
        title: "First: the diagnostics",
        keywords: "diagnostics check what does forge find versions status programs",
        body: [
          "**Settings > Diagnostics** shows what FORGE finds on your computer: Git, GitHub CLI, Python, and for each provider the program, version, sign-in with account and plan, and what FORGE can do with it. **Check again** reads everything again.",
          "If it says **not found** or **not signed in**, the matching section below helps.",
        ],
      },
    },
    {
      id: "login-expired",
      de: {
        title: "Anmeldung abgelaufen",
        keywords: "claude-anmeldung abgelaufen nicht angemeldet 401 unauthorized neu anmelden login geht nicht browser code einfügen oauth",
        body: [
          "Der Anbieter hat die Anmeldung abgelehnt. Bei Claude Code öffnet FORGE dann den Dialog **Claude-Anmeldung abgelaufen**.",
          {
            steps: [
              "Klicke im Dialog auf **Anmelden**, oder öffne **Einstellungen > Anbieter** und melde dich dort neu an.",
              "Melde dich im Browser an. FORGE übernimmt die Anmeldung von selbst.",
              "Kommt nichts an, klicke auf **Anmeldeseite erneut öffnen** oder **Mit Code anmelden** und füge den Code von der Seite ein.",
              "Schick die abgelehnte Nachricht noch einmal.",
            ],
          },
          "Steht in FORGE, dass die Anmeldung bei Claude bald endet, melde dich vorher neu an. Sonst scheitern laufende Sessions.",
        ],
      },
      en: {
        title: "Sign-in expired",
        keywords: "claude sign-in expired not signed in 401 unauthorized sign in again login does not work browser paste code oauth",
        body: [
          "The provider rejected the sign-in. With Claude Code, FORGE then opens the dialog **Claude sign-in expired**.",
          {
            steps: [
              "Click **Sign in** in the dialog, or open **Settings > Providers** and sign in again there.",
              "Sign in in the browser. FORGE picks up the sign-in by itself.",
              "If nothing arrives, click **Open sign-in page again** or **Sign in with code** and paste the code from the page.",
              "Send the rejected message once more.",
            ],
          },
          "If FORGE says that the Claude sign-in ends soon, sign in again before that. Otherwise running sessions fail.",
        ],
      },
    },
    {
      id: "program-not-found",
      de: {
        title: "Claude Code, Codex oder Antigravity nicht gefunden",
        keywords: "nicht installiert programm fehlt cli not found pfad path command not found antwortet nicht installation fehlgeschlagen",
        body: [
          {
            steps: [
              "Öffne **Einstellungen > Anbieter**.",
              "Steht dort **Nicht installiert**, klicke auf **Installieren**. FORGE nutzt den offiziellen Installer.",
              "Ist das Programm schon da, klappe die Karte auf und trag seinen Pfad ein: **Pfad zur Claude-CLI** oder **Programm**.",
              "Klicke unter **Einstellungen > Diagnose** auf **Neu prüfen**.",
            ],
          },
          { note: "Zeigt ein eingetragener Pfad auf eine Datei, die es nicht mehr gibt, leere das Feld. FORGE sucht das Programm dann selbst." },
        ],
      },
      en: {
        title: "Claude Code, Codex or Antigravity not found",
        keywords: "not installed program missing cli not found path command not found not responding installation failed",
        body: [
          {
            steps: [
              "Open **Settings > Providers**.",
              "If it says **Not installed**, click **Install**. FORGE uses the official installer.",
              "If the program is already there, unfold the card and enter its path: **Path to the Claude CLI** or **Program**.",
              "Click **Check again** under **Settings > Diagnostics**.",
            ],
          },
          { note: "If a path you entered points to a file that no longer exists, clear the field. FORGE then finds the program itself." },
        ],
      },
    },
    {
      id: "program-update-failed",
      de: {
        title: "Ein Update der KI-Programme schlägt beim Start fehl",
        keywords: "ki-programme werden aktualisiert ein update ist fehlgeschlagen start hängt lädt ewig claude update homebrew npm",
        body: [
          "Beim Start aktualisiert FORGE Claude Code und die installierten Programme der anderen Anbieter. Klappt eines nicht, hast du zwei Knöpfe:",
          {
            list: [
              "**Erneut versuchen** startet das Update noch einmal.",
              "**Ohne Update weiter** öffnet FORGE mit der installierten Version.",
            ],
          },
          "Passiert es bei jedem Start, zeigt der Pfad des Programms vielleicht auf eine Fassung, die ein anderes Werkzeug installiert hat. Prüfe ihn unter **Einstellungen > Anbieter**.",
        ],
      },
      en: {
        title: "An update of the AI programs fails at startup",
        keywords: "updating the ai programs an update failed startup hangs loads forever claude update homebrew npm",
        body: [
          "At startup, FORGE updates Claude Code and the installed programs of the other providers. If one fails, there are two buttons:",
          {
            list: [
              "**Try again** starts the update once more.",
              "**Go on without update** opens FORGE with the installed version.",
            ],
          },
          "If it happens at every start, the program's path may point to a copy that another tool installed. Check it under **Settings > Providers**.",
        ],
      },
    },
    {
      id: "limit-reached",
      de: {
        title: "Nutzungslimit erreicht",
        keywords: "limit voll 5-stunden-limit wochenlimit usage limit reached session stoppt wann geht es weiter reset zu viele anfragen",
        body: [
          "Dein Abo hat sein Limit für dieses Zeitfenster erreicht. FORGE zeigt, wann es zurückgesetzt wird, und macht danach selbst weiter. Der Rechner und FORGE müssen dafür laufen.",
          {
            list: [
              "Willst du das nicht, klicke in der Session auf **Nicht automatisch weitermachen**.",
              "Musst du sofort weiterarbeiten, wechsle im Modellmenü der Session zu einem anderen Anbieter, siehe [Modelle](models).",
              "Was dein Limit verbraucht, steht unter [Nutzung und Limits](usage).",
            ],
          },
        ],
      },
      en: {
        title: "Usage limit reached",
        keywords: "limit full 5-hour limit weekly limit usage limit reached session stops when does it continue reset too many requests",
        body: [
          "Your plan has reached its limit for this time window. FORGE shows when it resets and then continues by itself. The computer and FORGE have to be running for that.",
          {
            list: [
              "If you do not want that, click **Don't continue automatically** in the session.",
              "To keep working right away, switch to another provider in the session's model menu, see [Models](models).",
              "What uses up your limit is described under [Usage and limits](usage).",
            ],
          },
        ],
      },
    },
    {
      id: "session-hangs",
      de: {
        title: "Eine Session hängt oder antwortet nicht",
        keywords: "keine antwort lädt ewig reagiert nicht eingefroren hintergrunddienst läuft nicht überlastet overloaded neuer versuch stoppen abbrechen",
        body: [
          {
            head: ["Was du siehst", "Was hilft"],
            rows: [
              ["Eine Karte mit Freigabe oder Rückfrage", "Die KI wartet auf dich. Antworte dort oder auf der Startseite unter **Wartet auf dich**."],
              ["**Der Dienst des Anbieters ist überlastet.**", "Warten. Der nächste Versuch startet von selbst, die Zeit steht daneben."],
              ["Eine Aufgabe unter **Im Hintergrund**", "Ein Befehl oder Subagent läuft noch. Du kannst ihn einzeln stoppen."],
              ["Lange nichts Neues", "Drücke [[Esc]] und schick eine neue Nachricht. Hilft das nicht, beende die Session und setze sie fort. Der Verlauf bleibt."],
              ["**Der FORGE-Hintergrunddienst läuft nicht.**", "Klicke im Hauptfenster auf **Neu starten**."],
            ],
          },
        ],
      },
      en: {
        title: "A session hangs or does not answer",
        keywords: "no answer loads forever not responding frozen background service is not running overloaded next attempt stop cancel",
        body: [
          {
            head: ["What you see", "What helps"],
            rows: [
              ["A card with an approval or a question", "The AI is waiting for you. Answer there or on the home page under **Waiting for you**."],
              ["**The provider's service is overloaded.**", "Wait. The next attempt starts by itself, the time is shown next to it."],
              ["A task under **In background**", "A command or subagent is still running. You can stop it on its own."],
              ["Nothing new for a long time", "Press [[Esc]] and send a new message. If that does not help, end the session and resume it. The history stays."],
              ["**The FORGE background service is not running.**", "Click **Restart** in the main window."],
            ],
          },
        ],
      },
    },
    {
      id: "blocked-command",
      de: {
        title: "Ein Befehl wird blockiert",
        keywords: "von der forge-policy blockiert ist in forge gesperrt zugriff gesperrt von auto mode abgelehnt darf nicht",
        body: [
          "**Von der FORGE-Policy blockiert** heißt: Eine Regel der [Sperrliste](blocklist) hat den Aufruf verhindert. Führe den Befehl selbst im Terminal aus, oder schalte die Regel unter **Einstellungen > Sperrliste** aus.",
          "**Von Auto Mode abgelehnt** kommt von Claude Code im Profil **Auto**. Wähle ein anderes [Profil](permissions), wenn du selbst entscheiden willst.",
        ],
      },
      en: {
        title: "A command is blocked",
        keywords: "blocked by forge policy is blocked in forge access blocked refused by auto mode not allowed",
        body: [
          "**Blocked by FORGE policy** means: a rule of the [blocklist](blocklist) stopped the call. Run the command yourself in the terminal, or switch the rule off under **Settings > Blocklist**.",
          "**Refused by auto mode** comes from Claude Code in the **Auto** profile. Choose another [profile](permissions) if you want to decide yourself.",
        ],
      },
    },
    {
      id: "first-start-blocked",
      de: {
        title: "Windows oder macOS blockiert FORGE",
        keywords: "smartscreen der computer wurde durch windows geschützt trotzdem ausführen gatekeeper nicht geöffnet entwickler nicht verifiziert beschädigt quarantine dennoch öffnen",
        body: [
          "Windows zeigt eine SmartScreen-Warnung: Klicke auf **Weitere Informationen** und dann auf **Trotzdem ausführen**.",
          "macOS blockiert den ersten Start, wenn du die dmg heruntergeladen hast. FORGE ist nicht von Apple notarisiert.",
          {
            steps: [
              "Zieh FORGE in den Ordner **Programme** und starte es einmal.",
              "Öffne **Systemeinstellungen > Datenschutz & Sicherheit**.",
              "Klicke auf **Dennoch öffnen**.",
            ],
          },
          "Oder entferne die Sperre im Terminal:",
          { code: "xattr -dr com.apple.quarantine /Applications/FORGE.app" },
          "Mit dem Befehl von der [Download-Seite](/download) installiert, fragt macOS nicht.",
        ],
      },
      en: {
        title: "Windows or macOS blocks FORGE",
        keywords: "smartscreen windows protected your pc run anyway gatekeeper cannot be opened unidentified developer damaged quarantine open anyway",
        body: [
          "Windows shows a SmartScreen warning: click **More info** and then **Run anyway**.",
          "macOS blocks the first start if you downloaded the dmg. FORGE is not notarized by Apple.",
          {
            steps: [
              "Drag FORGE into the **Applications** folder and start it once.",
              "Open **System Settings > Privacy & Security**.",
              "Click **Open Anyway**.",
            ],
          },
          "Or remove the block in the terminal:",
          { code: "xattr -dr com.apple.quarantine /Applications/FORGE.app" },
          "Installed with the command from the [download page](/download), macOS does not ask.",
        ],
      },
    },
    {
      id: "update-fails",
      de: {
        title: "Ein Update von FORGE klappt nicht",
        keywords: "update fehlgeschlagen prüfung fehlgeschlagen github begrenzt anfragen rate limit signatur prüfsumme nicht vollständig installiert setup.exe veraltet",
        body: [
          {
            head: ["Meldung", "Lösung"],
            rows: [
              ["GitHub begrenzt Anfragen ohne Anmeldung", "In spätestens einer Stunde geht es wieder. Mit einer [GitHub](github)-Anmeldung in FORGE sofort."],
              ["Signatur oder Prüfsumme stimmt nicht", "FORGE hat den Download verworfen. Versuch es unter **Einstellungen > Updates** noch einmal."],
              ["**FORGE ist nicht vollständig installiert.**", "Klicke auf **Vollständig installieren** (Windows). Lädt FORGE den Installer nicht selbst, lade die setup.exe von der Release-Seite und wähle sie mit **setup.exe auswählen**."],
              ["Unter macOS kommt kein Update an", "FORGE muss im Ordner **Programme** liegen, sonst kann es sich nicht aktualisieren."],
              ["Unter Linux kommt kein Update an", "Das deb-Paket aktualisierst du von Hand mit der neuen Datei. Nur das AppImage aktualisiert sich selbst."],
            ],
          },
          "Hilft nichts, installiere FORGE über die [Download-Seite](/download) neu. Deine Daten liegen im Datenordner und bleiben.",
        ],
      },
      en: {
        title: "An update of FORGE fails",
        keywords: "update failed check failed github limits requests rate limit signature checksum not completely installed setup.exe outdated",
        body: [
          {
            head: ["Message", "Solution"],
            rows: [
              ["GitHub limits requests without a sign-in", "It works again within an hour. With a [GitHub](github) sign-in in FORGE, right away."],
              ["Signature or checksum does not match", "FORGE discarded the download. Try again under **Settings > Updates**."],
              ["**FORGE is not completely installed.**", "Click **Install completely** (Windows). If FORGE cannot download the installer itself, get the setup.exe from the release page and select it with **Choose setup.exe**."],
              ["No update arrives on macOS", "FORGE has to be in the **Applications** folder, otherwise it cannot update itself."],
              ["No update arrives on Linux", "Update the deb package by hand with the new file. Only the AppImage updates itself."],
            ],
          },
          "If nothing helps, install FORGE again from the [download page](/download). Your data is in the data folder and stays.",
        ],
      },
    },
    {
      id: "git-missing",
      de: {
        title: "Git wurde nicht gefunden",
        keywords: "git fehlt git nicht installiert xcode-select command line tools apt install git git not found python fehlt",
        body: [
          "Unter Windows bringt FORGE Git mit. Fehlt es, ist die Installation unvollständig: Öffne **Einstellungen > Updates** und klicke auf **Vollständig installieren**.",
          "macOS, im Terminal:",
          { code: "xcode-select --install" },
          "Debian und Ubuntu:",
          { code: "sudo apt install git python3" },
          "Klicke danach unter **Einstellungen > Diagnose** auf **Neu prüfen**. Ein Projekt kann auch ganz [ohne Git](projects) arbeiten.",
        ],
      },
      en: {
        title: "Git was not found",
        keywords: "git missing git not installed xcode-select command line tools apt install git not found python missing",
        body: [
          "On Windows, FORGE brings Git along. If it is missing, the installation is incomplete: open **Settings > Updates** and click **Install completely**.",
          "macOS, in the terminal:",
          { code: "xcode-select --install" },
          "Debian and Ubuntu:",
          { code: "sudo apt install git python3" },
          "Then click **Check again** under **Settings > Diagnostics**. A project can also work entirely [without Git](projects).",
        ],
      },
    },
    {
      id: "push-rejected",
      de: {
        title: "Push wird abgelehnt",
        keywords: "push fehlgeschlagen rejected non-fast-forward konflikte mit dem remote kein remote origin keine berechtigung permission denied neue commits auf dem server",
        body: [
          {
            head: ["Ursache", "Lösung"],
            rows: [
              ["Auf dem Server gibt es neue Commits", "FORGE übernimmt sie beim Push von selbst. Kamen sie währenddessen dazu, pushe noch einmal."],
              ["**Konflikte mit dem Remote**", "Lass die KI die Stände in einer neuen Session zusammenführen. Sie fragt, wenn etwas unklar ist."],
              ["Kein Remote origin", "Veröffentliche das Projekt im [Git-Bereich](git) oder trag dort eine Adresse ein."],
              ["Keine Berechtigung", "Melde dich unter **Einstellungen > GitHub** mit einem Konto an, das in das Repository schreiben darf."],
              ["Die KI darf nicht pushen", "Eine Regel der [Sperrliste](blocklist) greift, etwa beim Force-Push."],
            ],
          },
        ],
      },
      en: {
        title: "Push is rejected",
        keywords: "push failed rejected non-fast-forward conflicts with the remote no remote origin permission denied new commits on the server",
        body: [
          {
            head: ["Cause", "Solution"],
            rows: [
              ["The server has new commits", "FORGE takes them over by itself when pushing. If they arrived in the meantime, push again."],
              ["Conflicts with the remote", "Let the AI merge the states in a new session. It asks when something is unclear."],
              ["No remote origin", "Publish the project in the [Git tab](git) or enter an address there."],
              ["No permission", "Sign in under **Settings > GitHub** with an account that may write to the repository."],
              ["The AI may not push", "A rule of the [blocklist](blocklist) applies, for example for a force push."],
            ],
          },
        ],
      },
    },
    {
      id: "agent-not-merged",
      de: {
        title: "Ein Agent lässt sich nicht zusammenführen",
        keywords: "merge konflikt agent noch nicht zusammengeführt wartet aufs zusammenführen worktree ordner wird benutzt branch gibt es nicht mehr",
        body: [
          {
            head: ["Grund", "Lösung"],
            rows: [
              ["Änderungen kollidieren", "Der Agent löst die Konflikte in seiner Session. Danach führst du ihn erneut zusammen."],
              ["Offene Änderungen im Projekt an denselben Stellen", "Committe sie im Projekt. FORGE versucht es danach wieder."],
              ["Im Projekt arbeitet gerade eine Session an denselben Dateien", "Warte, bis sie fertig ist."],
              ["Der Ausgangsbranch fehlt", "Lege ihn wieder an. Der Agent geht immer in den Branch zurück, von dem er gestartet ist."],
              ["Der Agent hat nichts geändert", "Es gibt nichts zusammenzuführen. Verwirf ihn."],
              ["Der Ordner lässt sich nicht löschen", "Schließe Terminal, Editor oder Explorer, die ihn noch geöffnet haben."],
            ],
          },
          "Den Stand jedes Agenten siehst du im Projekt unter **Agenten**, siehe [Parallele Agenten](agents).",
        ],
      },
      en: {
        title: "An agent cannot be merged",
        keywords: "merge conflict agent not merged yet waiting to be merged worktree folder in use branch no longer exists",
        body: [
          {
            head: ["Reason", "Solution"],
            rows: [
              ["Changes collide", "The agent resolves the conflicts in its session. Then merge it again."],
              ["Open changes in the project in the same places", "Commit them in the project. FORGE then tries again."],
              ["A session in the project is working on the same files", "Wait until it is done."],
              ["The branch it started from is missing", "Create it again. An agent always goes back into the branch it started from."],
              ["The agent changed nothing", "There is nothing to merge. Discard it."],
              ["The folder cannot be deleted", "Close the terminal, editor or file manager that still has it open."],
            ],
          },
          "The state of every agent is shown in the project under **Agents**, see [Parallel agents](agents).",
        ],
      },
    },
    {
      id: "dev-server",
      de: {
        title: "Der Dev-Server startet nicht",
        keywords: "dev-server abgestürzt nicht gestartet kein dev-server-befehl bekannt port belegt node_modules fehlen test-datenbank startet nicht",
        body: [
          {
            steps: [
              "Öffne im Projekt den Reiter **Dev-Tools** und lies die Ausgabe des Dev-Servers.",
              "Prüfe den **Startbefehl**. Erkennt FORGE keinen, trag ihn selbst ein, zum Beispiel `pnpm dev`.",
              "Fehlen Abhängigkeiten, installiere sie im Projektordner.",
              "Ist der Port belegt, beende das Programm, das ihn nutzt.",
            ],
          },
          "Startet die Test-Datenbank nicht, steht der Grund in ihrem **Protokoll**. Ist ihr Port belegt, ändere ihn in den [Dev-Tools](dev-tools). Beim ersten Start braucht sie Internet, weil FORGE PostgreSQL lädt.",
        ],
      },
      en: {
        title: "The dev server does not start",
        keywords: "dev server crashed not started no dev server command known port in use node_modules missing test database does not start",
        body: [
          {
            steps: [
              "Open the **Dev tools** tab in the project and read the output of the dev server.",
              "Check the **Start command**. If FORGE detects none, enter it yourself, for example `pnpm dev`.",
              "If dependencies are missing, install them in the project folder.",
              "If the port is in use, quit the program that uses it.",
            ],
          },
          "If the test database does not start, its log shows the reason. If its port is in use, change it in the [dev tools](dev-tools). It needs internet on the first start because FORGE downloads PostgreSQL.",
        ],
      },
    },
    {
      id: "preview-empty",
      de: {
        title: "Die Vorschau zeigt nichts",
        keywords: "vorschau leer kein screenshot kein browser für die vorschau gefunden edge chrome verbindung abgelehnt antwortet nichts keine vorher nachher bilder",
        body: [
          {
            head: ["Ursache", "Lösung"],
            rows: [
              ["Kein Browser gefunden", "FORGE nutzt Microsoft Edge oder Google Chrome. Installiere einen der beiden."],
              ["Verbindung abgelehnt", "Starte den Dev-Server in den [Dev-Tools](dev-tools)."],
              ["Der Dev-Server hat keine Adresse ausgegeben", "Warte kurz oder nenn der KI die Adresse, zum Beispiel `http://localhost:3000`."],
              ["Die Seite leitet nach außen um", "Die Vorschau öffnet nur Adressen auf diesem Rechner."],
              ["Keine Vorher-Nachher-Bilder", "Sie entstehen nur, wenn die KI Oberflächendateien ändert, während der Dev-Server läuft. Prüfe die Einstellung unter **Einstellungen > Sessions**."],
            ],
          },
          "Mehr dazu unter [Vorschau](preview).",
        ],
      },
      en: {
        title: "The preview shows nothing",
        keywords: "preview empty no screenshot no browser found for the preview edge chrome connection refused nothing answers no before after images",
        body: [
          {
            head: ["Cause", "Solution"],
            rows: [
              ["No browser found", "FORGE uses Microsoft Edge or Google Chrome. Install one of them."],
              ["Connection refused", "Start the dev server in the [dev tools](dev-tools)."],
              ["The dev server printed no address", "Wait a moment or tell the AI the address, for example `http://localhost:3000`."],
              ["The page redirects to the outside", "The preview only opens addresses on this computer."],
              ["No before and after images", "They are only made when the AI changes interface files while the dev server is running. Check the setting under **Settings > Sessions**."],
            ],
          },
          "More under [Preview](preview).",
        ],
      },
    },
    {
      id: "sync-password",
      de: {
        title: "Sync-Passwort vergessen oder Abgleich fehlgeschlagen",
        keywords: "sync passwort falsch passt nicht zu den daten auf github abgleich fehlgeschlagen entsperren repository ist öffentlich",
        body: [
          "FORGE kann das Sync-Passwort nicht wiederherstellen. Läuft die Synchronisierung noch auf einem anderen PC, nimm dort **GitHub mit diesem PC überschreiben** und lege ein neues Passwort fest. Sonst klickst du auf diesem PC auf **Passwort vergessen**.",
          { warn: "Dabei ersetzt der Stand dieses PCs alles auf GitHub. Die anderen PCs brauchen danach das neue Passwort." },
          "Schlägt der Abgleich fehl, prüfe unter **Einstellungen > GitHub** die Anmeldung und klicke unter **Einstellungen > Sicherung und Sync** auf **Jetzt abgleichen**. Hast du `forge-data` auf öffentlich gestellt, stell es auf GitHub wieder auf privat: FORGE schreibt nur in ein privates Repository.",
          "Mehr dazu unter [Synchronisierung](sync).",
        ],
      },
      en: {
        title: "Forgot the sync password or sync failed",
        keywords: "wrong sync password does not match the data on github sync failed unlock repository is public",
        body: [
          "FORGE cannot recover the sync password. If sync still runs on another PC, use **Overwrite GitHub with this PC** there and set a new password. Otherwise click **Forgot password** on this PC.",
          { warn: "This PC's state then replaces everything on GitHub. The other PCs need the new password afterwards." },
          "If the sync fails, check the sign-in under **Settings > GitHub** and click **Sync now** under **Settings > Backup and sync**. If you made `forge-data` public, set it back to private on GitHub: FORGE only writes to a private repository.",
          "More under [Sync](sync).",
        ],
      },
    },
    {
      id: "microphone",
      de: {
        title: "Diktat: kein Mikrofon oder nichts erkannt",
        keywords: "mikrofon nicht verfügbar zugriff verweigert spracheingabe geht nicht diktieren keine verbindung zum sprachdienst nichts erkannt",
        body: [
          {
            head: ["Meldung", "Lösung"],
            rows: [
              ["Zugriff verweigert, Windows", "Erlaube in Windows unter Einstellungen, Datenschutz und Sicherheit, Mikrofon den Zugriff für Desktop-Apps."],
              ["Zugriff verweigert, macOS", "Klicke auf **Zugriff anfragen**. Sonst erlaube es unter Systemeinstellungen, Datenschutz & Sicherheit, Mikrofon."],
              ["Zugriff verweigert, Linux", "Erlaube FORGE das Mikrofon in den Einstellungen deines Systems."],
              ["**Kein Mikrofon gefunden.**", "Schließ ein Mikrofon an und prüfe, ob das System es erkennt."],
              ["**Nichts erkannt**", "In der Aufnahme war keine Sprache. Prüfe, ob das richtige Mikrofon das Standardgerät ist."],
              ["Anmeldung nötig oder abgelaufen", "Das Diktat nutzt die Spracheingabe von Claude und braucht ein angemeldetes Claude-Abo."],
            ],
          },
        ],
      },
      en: {
        title: "Dictation: no microphone or nothing recognized",
        keywords: "microphone not available access denied voice input does not work dictate no connection to voice service nothing recognized",
        body: [
          {
            head: ["Message", "Solution"],
            rows: [
              ["Access denied, Windows", "In Windows, allow access for desktop apps under Settings, Privacy & security, Microphone."],
              ["Access denied, macOS", "Click **Request access**. Otherwise allow it under System Settings, Privacy & Security, Microphone."],
              ["Access denied, Linux", "Allow FORGE to use the microphone in your system settings."],
              ["**No microphone found.**", "Connect a microphone and check that the system recognizes it."],
              ["**Nothing recognized**", "There was no speech in the recording. Check that the right microphone is the default device."],
              ["Sign-in needed or expired", "Dictation uses Claude's voice input and needs a signed-in Claude subscription."],
            ],
          },
        ],
      },
    },
    {
      id: "memory",
      de: {
        title: "FORGE braucht viel Arbeitsspeicher",
        keywords: "ram langsam speicher voll prozess node claude viele sessions rechner ruckelt cpu performance",
        body: [
          "Jede offene Session hat einen eigenen Prozess des Anbieters, dazu kommen ihre MCP-Server. Ein untätiger Prozess belegt rund 200 MB.",
          {
            list: [
              "Stelle **Untätige Sessions schließen nach** unter **Einstellungen > Sessions** auf 15 Minuten. Der Verlauf bleibt, die nächste Nachricht startet den Prozess wieder.",
              "Schalte MCP-Server aus, die du nicht brauchst, siehe [Erweiterungen](extensions).",
              "Stoppe Dev-Server und Test-Datenbanken, die du nicht mehr brauchst. Die Startseite zeigt alle unter **Läuft gerade**.",
              "Lass weniger Agenten gleichzeitig arbeiten.",
            ],
          },
          { note: "Wird der Speicher unter Windows oder Linux knapp, schließt FORGE untätige Sessions schon nach 10 Minuten, sofern das Schließen nicht ausgeschaltet ist." },
        ],
      },
      en: {
        title: "FORGE uses a lot of memory",
        keywords: "ram slow memory full process node claude many sessions computer lags cpu performance",
        body: [
          "Every open session has its own process of the provider, plus its MCP servers. An idle process takes about 200 MB.",
          {
            list: [
              "Set **Close idle sessions after** under **Settings > Sessions** to 15 minutes. The history stays, the next message starts the process again.",
              "Switch off MCP servers you do not need, see [Extensions](extensions).",
              "Stop dev servers and test databases you no longer need. The home page shows all of them under **Running now**.",
              "Let fewer agents work at the same time.",
            ],
          },
          { note: "When memory runs low on Windows or Linux, FORGE closes idle sessions after 10 minutes already, unless closing is switched off." },
        ],
      },
    },
    {
      id: "folder-missing",
      de: {
        title: "Der Projektordner fehlt",
        keywords: "ordner fehlt projekt verschoben umbenannt pfad falsch existiert nicht mehr projekt weg laufwerk",
        body: [
          "Du hast den Ordner verschoben, umbenannt oder gelöscht. Sessions und Git sind so lange ausgeschaltet.",
          {
            steps: [
              "Öffne die Projektliste. Der Filter **Ordner fehlt** zeigt alle betroffenen Projekte.",
              "Wähle beim Projekt **Ordner neu festlegen**.",
              "Nimm einen gefundenen Ordner oder wähle den neuen Ort und klicke auf **Übernehmen**. Die Sessions ziehen mit.",
            ],
          },
          "Gibt es den Ordner nicht mehr, entferne das Projekt aus FORGE oder klone es neu.",
        ],
      },
      en: {
        title: "The project folder is missing",
        keywords: "folder missing project moved renamed wrong path no longer exists project gone drive",
        body: [
          "You moved, renamed or deleted the folder. Sessions and Git are off until it is back.",
          {
            steps: [
              "Open the project list. The filter **Folder missing** shows all affected projects.",
              "Choose **Set folder again** on the project.",
              "Take a folder FORGE found or choose the new place and click **Apply**. The sessions move along.",
            ],
          },
          "If the folder no longer exists, remove the project from FORGE or clone it again.",
        ],
      },
    },
    {
      id: "report-bug",
      de: {
        title: "Einen Fehler melden",
        keywords: "bug melden issue github support kontakt vorschlag idee feedback sicherheitslücke",
        body: [
          {
            steps: [
              "Notiere die Version von FORGE und die Angaben aus **Einstellungen > Diagnose**.",
              "Öffne ein [neues Issue auf GitHub](https://github.com/vanturis/forge/issues/new/choose), auf Deutsch oder Englisch.",
              "Beschreibe, was du getan hast, was du erwartet hast und was stattdessen passiert ist. Ein Screenshot hilft.",
            ],
          },
          "Issues sind öffentlich. Entferne vorher Pfade, Namen und Schlüssel, die niemand sehen soll.",
          { warn: "Melde Sicherheitslücken nicht als Issue, sondern vertraulich über [Report a vulnerability](https://github.com/vanturis/forge/security/advisories/new)." },
        ],
      },
      en: {
        title: "Report a bug",
        keywords: "report bug issue github support contact suggestion idea feedback security vulnerability",
        body: [
          {
            steps: [
              "Note the version of FORGE and the details from **Settings > Diagnostics**.",
              "Open a [new issue on GitHub](https://github.com/vanturis/forge/issues/new/choose), in English or German.",
              "Describe what you did, what you expected and what happened instead. A screenshot helps.",
            ],
          },
          "Issues are public. Remove paths, names and keys nobody should see first.",
          { warn: "Do not report security vulnerabilities as an issue, but confidentially through [Report a vulnerability](https://github.com/vanturis/forge/security/advisories/new)." },
        ],
      },
    },
  ],
});
