import { definePage } from "../types";

export default definePage({
  de: {
    title: "GitHub",
    lead: "Einmal anmelden, dann klonst du private Repositories, pushst und erstellst Pull Requests aus FORGE.",
    keywords: "github konto verbinden repository pull request gh cli",
  },
  en: {
    title: "GitHub",
    lead: "Sign in once, then clone private repositories, push and create pull requests from FORGE.",
    keywords: "github account connect repository pull request gh cli",
  },
  sections: [
    {
      id: "sign-in",
      de: {
        title: "Bei GitHub anmelden",
        keywords: "github login anmelden verbinden einmal-code device code token zugang privates repository authentication failed permission denied",
        body: [
          {
            steps: [
              "Öffne **Einstellungen > GitHub** und klicke auf **Mit GitHub anmelden**.",
              "FORGE zeigt einen Einmal-Code. Kopiere ihn und gib ihn auf der Seite von GitHub ein. **GitHub öffnen** bringt dich dorthin.",
              "Bestätige im Browser. FORGE erkennt die Anmeldung von selbst.",
            ],
          },
          "Die Anmeldung läuft über die GitHub CLI, die FORGE mitbringt. Das Token liegt unter Windows im Anmeldeinformationsspeicher, unter macOS im Schlüsselbund und unter Linux bei der GitHub CLI. FORGE speichert es nicht. Auch `git` benutzt diese Anmeldung.",
          "FORGE arbeitet mit github.com. Repositories anderer Anbieter kannst du per URL klonen, pushen und pullen, nur Pull Requests und das Anlegen von Repositories gehen dort nicht.",
        ],
      },
      en: {
        title: "Sign in to GitHub",
        keywords: "github login connect one-time code device code token access private repository authentication failed permission denied",
        body: [
          {
            steps: [
              "Open **Settings > GitHub** and click **Sign in with GitHub**.",
              "FORGE shows a one-time code. Copy it and enter it on GitHub's page. **Open GitHub** takes you there.",
              "Confirm in the browser. FORGE notices the sign-in by itself.",
            ],
          },
          "Sign-in runs through the GitHub CLI that comes with FORGE. The token is stored in Windows Credential Manager, in the macOS Keychain, or on Linux by the GitHub CLI. FORGE does not store it. `git` uses this sign-in too.",
          "FORGE works with github.com. You can clone, push and pull repositories of other hosts by URL, but pull requests and creating repositories do not work there.",
        ],
      },
    },
    {
      id: "sign-out",
      de: {
        title: "Abmelden",
        keywords: "github abmelden logout konto wechseln anderes konto",
        body: [
          "Klicke unter **Einstellungen > GitHub** auf **Abmelden**. FORGE und `git` können danach nicht mehr auf deine privaten Repositories zugreifen, bis du dich erneut anmeldest. Für ein anderes Konto meldest du dich ab und mit dem neuen wieder an.",
        ],
      },
      en: {
        title: "Sign out",
        keywords: "github logout switch account other account",
        body: [
          "Click **Sign out** under **Settings > GitHub**. FORGE and `git` can then no longer access your private repositories until you sign in again. For another account, sign out and sign in with the new one.",
        ],
      },
    },
    {
      id: "publish",
      de: {
        title: "Projekt auf GitHub veröffentlichen",
        keywords: "repository anlegen erstellen hochladen neues repo organisation privat öffentlich veröffentlichen kein remote organisation fehlt",
        body: [
          "Hat ein Projekt noch kein Remote, steht im Bereich **Git** der Knopf **Veröffentlichen**.",
          {
            steps: [
              "Klicke auf **Veröffentlichen**.",
              "Wähle unter **Anlegen in** dein persönliches Konto oder eine Organisation.",
              "Prüfe Name und Sichtbarkeit. **Privat** ist vorausgewählt.",
              "Bestätige. FORGE legt das Repository an, verbindet es als `origin` und pusht den aktuellen Branch.",
            ],
          },
          "Für neue Projekte geht das auch gleich beim [Hinzufügen](projects) mit **Repository auf GitHub anlegen**.",
        ],
      },
      en: {
        title: "Publish a project on GitHub",
        keywords: "create repository upload new repo organization private public publish no remote organization missing",
        body: [
          "If a project has no remote yet, the **Git** area shows the **Publish** button.",
          {
            steps: [
              "Click **Publish**.",
              "Under **Create in** choose your personal account or an organization.",
              "Check name and visibility. **Private** is preselected.",
              "Confirm. FORGE creates the repository, connects it as `origin` and pushes the current branch.",
            ],
          },
          "For new projects you can also do this right when [adding them](projects) with **Create repository on GitHub**.",
        ],
      },
    },
    {
      id: "pull-requests",
      de: {
        title: "Pull Requests",
        keywords: "pull request erstellen pr öffnen entwurf draft checks review status merge request ci rot fehlgeschlagen beheben logs knopf ausgegraut feature branch",
        body: [
          "Im Bereich **Git** steht über dem Verlauf der Pull Request des aktuellen Branches: Nummer, Titel, Status, ob die Checks laufen oder rot sind, und ob er freigegeben ist. Ein Klick öffnet ihn auf GitHub.",
          {
            steps: [
              "Lege einen [Branch](git) an und committe deine Arbeit. Auf `main` und `master` ist **Erstellen** gesperrt.",
              "Klicke neben **Kein Pull Request** auf **Erstellen**.",
              "FORGE schlägt Titel, Beschreibung und Ziel-Branch vor. **Vorschlag** erzeugt den Text neu.",
              "Setze bei Bedarf **Als Entwurf** und bestätige. FORGE pusht den Branch vorher, ohne Force-Push.",
            ],
          },
          "Sind Checks rot, steht daneben **Beheben**. Eine neue Session liest die Logs von GitHub Actions, behebt die Ursache und committet. Den Push machst du selbst, danach laufen die Checks neu.",
          "Die Zeile erscheint nur, wenn das Remote auf GitHub liegt und du angemeldet bist. Zusammenführen und kommentieren kannst du den Pull Request auf GitHub.",
        ],
      },
      en: {
        title: "Pull requests",
        keywords: "create pull request open pr draft checks review status merge request ci red failed fix logs button greyed out feature branch",
        body: [
          "In the **Git** area, the pull request of the current branch is shown above the history: number, title, state, whether checks are running or failing, and whether it is approved. A click opens it on GitHub.",
          {
            steps: [
              "Create a [branch](git) and commit your work. **Create** is disabled on `main` and `master`.",
              "Click **Create** next to **No pull request**.",
              "FORGE suggests title, description and target branch. **Suggest** writes the text again.",
              "Tick **As draft** if needed and confirm. FORGE pushes the branch first, without a force push.",
            ],
          },
          "If checks fail, **Fix** appears next to it. A new session reads the logs from GitHub Actions, fixes the cause and commits. You push yourself, then the checks run again.",
          "The line only appears if the remote is on GitHub and you are signed in. You merge and comment on the pull request on GitHub.",
        ],
      },
    },
    {
      id: "identity",
      de: {
        title: "Name und E-Mail für Commits",
        keywords: "git autor ändern user.name user.email identität falscher name commit please tell me who you are git config",
        body: [
          "Unter **Einstellungen > GitHub > Name und E-Mail für Commits** legst du fest, wer als Autor in den Commits dieses Computers steht. Das gilt auch für Commits der KI und von FORGE.",
          "Die Angaben landen in der globalen Git-Konfiguration, also als `user.name` und `user.email`. Sie gelten damit auch im Terminal.",
        ],
      },
      en: {
        title: "Name and email for commits",
        keywords: "change git author user.name user.email identity wrong name commit please tell me who you are git config",
        body: [
          "Under **Settings > GitHub > Name and email for commits** you set the author of the commits on this computer. This includes commits by the AI and by FORGE.",
          "The values go into the global Git configuration as `user.name` and `user.email`. They therefore apply in the terminal too.",
        ],
      },
    },
  ],
});
