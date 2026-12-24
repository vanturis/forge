import { definePage } from "../types";

export default definePage({
  de: {
    title: "Claude Code",
    lead: "Claude Code installieren, mit deinem Claude-Konto anmelden, das Konto wechseln und eine abgelaufene Anmeldung erneuern.",
    keywords: "claude anthropic opus sonnet haiku claude-abo pro max ultra",
  },
  en: {
    title: "Claude Code",
    lead: "Install Claude Code, sign in with your Claude account, switch accounts and renew an expired sign-in.",
    keywords: "claude anthropic opus sonnet haiku claude subscription plan pro max ultra",
  },
  sections: [
    {
      id: "install",
      de: {
        title: "Installieren",
        keywords: "claude code installieren cli nicht gefunden claude nicht gefunden claude code ist nicht installiert installation fehlgeschlagen installer beendet",
        body: [
          {
            steps: [
              "Öffne **Einstellungen > Anbieter**.",
              "Klicke auf der Karte von Claude Code auf **Installieren**. FORGE nutzt den offiziellen Installer von Anthropic. Das dauert etwa eine Minute.",
            ],
          },
          "Ist Claude Code schon installiert, findet FORGE es selbst. Die Anmeldung teilt FORGE mit Claude Code im Terminal: Bist du dort angemeldet, bist du es auch hier.",
        ],
      },
      en: {
        title: "Install",
        keywords: "install claude code cli not found claude not found claude code is not installed installation failed installer exited",
        body: [
          {
            steps: [
              "Open **Settings > Providers**.",
              "Click **Install** on the card of Claude Code. FORGE uses the official installer of Anthropic. It takes about a minute.",
            ],
          },
          "If Claude Code is already installed, FORGE finds it itself. FORGE shares the sign-in with Claude Code in the terminal: if you are signed in there, you are signed in here too.",
        ],
      },
    },
    {
      id: "sign-in",
      de: {
        title: "Anmelden",
        keywords: "login einloggen claude konto verbinden code von der anmeldeseite browser öffnet nicht warte auf die anmeldung mit code anmelden nicht angemeldet",
        body: [
          {
            steps: [
              "Klicke unter **Einstellungen > Anbieter** auf der Karte von Claude Code auf **Anmelden**.",
              "Melde dich auf der Seite an, die sich im Browser öffnet. FORGE übernimmt die Anmeldung von selbst.",
              "Öffnet sich die Seite nicht, klicke auf **Anmeldeseite erneut öffnen**.",
              "Kommt die Anmeldung nicht an, klicke auf **Mit Code anmelden**. Die Seite zeigt dann einen Code. Füge ihn in FORGE ein und klicke auf **Bestätigen**.",
            ],
          },
          { note: "FORGE startet Claude Code ohne `ANTHROPIC_API_KEY`, auch wenn die Variable auf deinem Rechner gesetzt ist. So gilt dein Abo, und es entstehen keine API-Kosten." },
        ],
      },
      en: {
        title: "Sign in",
        keywords: "login log in connect claude account code from the sign-in page browser does not open waiting for sign-in sign in with code not signed in",
        body: [
          {
            steps: [
              "Click **Sign in** on the card of Claude Code under **Settings > Providers**.",
              "Sign in on the page that opens in the browser. FORGE picks up the sign-in by itself.",
              "If the page does not open, click **Open sign-in page again**.",
              "If the sign-in does not arrive, click **Sign in with code**. The page then shows a code. Paste it into FORGE and click **Confirm**.",
            ],
          },
          { note: "FORGE starts Claude Code without `ANTHROPIC_API_KEY`, even if the variable is set on your computer. That way your subscription applies and there are no API costs." },
        ],
      },
    },
    {
      id: "switch-account",
      de: {
        title: "Konto wechseln oder abmelden",
        keywords: "anderes konto zweites konto account wechseln ausloggen logout abmelden claude konto ändern falsches konto",
        body: [
          "Beides findest du auf der Karte von Claude Code unter **Einstellungen > Anbieter** in der Zeile **Konto**. Es steht auch im Menü der Nutzungskarte unten in der Seitenleiste.",
          {
            steps: [
              "Klicke auf **Konto wechseln**.",
              "Melde dich im Browser mit dem anderen Konto an. Ist dort noch das bisherige angemeldet, wechsle es zuerst auf claude.ai.",
            ],
          },
          "Laufende Sessions wechseln spätestens nach einem Neustart zum neuen Konto.",
          { warn: "**Abmelden** gilt für den ganzen Rechner, auch für Claude Code im Terminal. Ohne einen anderen eingeschalteten und angemeldeten Anbieter lässt sich FORGE bis zur nächsten Anmeldung nicht nutzen." },
        ],
      },
      en: {
        title: "Switch account or sign out",
        keywords: "other account second account switch account log out logout sign out change claude account wrong account",
        body: [
          "You find both on the card of Claude Code under **Settings > Providers** in the row **Account**. They are also in the menu of the usage card at the bottom of the sidebar.",
          {
            steps: [
              "Click **Switch account**.",
              "Sign in with the other account in the browser. If the previous one is still signed in there, switch it on claude.ai first.",
            ],
          },
          "Running sessions switch to the new account after a restart at the latest.",
          { warn: "**Sign out** applies to the whole computer, also to Claude Code in the terminal. Without another provider that is switched on and signed in, FORGE cannot be used until you sign in again." },
        ],
      },
    },
    {
      id: "expired",
      de: {
        title: "Anmeldung abgelaufen",
        keywords: "claude-anmeldung abgelaufen token expired 401 authentication error oauth neu anmelden anmeldung endet in tagen claude code hat die anmeldung abgelehnt session bricht ab",
        body: [
          "Eine Anmeldung bei Claude hält nicht unbegrenzt. FORGE warnt ab zehn Tagen vor dem Ende: als Meldung, in der Nutzungskarte und unter **Einstellungen > Nutzung**. Klicke dort auf **Neu anmelden**, dann bricht kein Durchlauf ab.",
          "Ist sie schon abgelaufen, öffnet sich das Fenster **Claude-Anmeldung abgelaufen**.",
          {
            steps: ["Melde dich in diesem Fenster neu an.", "Schick die abgelehnte Nachricht noch einmal."],
          },
        ],
      },
      en: {
        title: "Sign-in expired",
        keywords: "claude sign-in expired token expired 401 authentication error oauth sign in again sign-in ends in days claude code rejected the sign-in session fails",
        body: [
          "A sign-in to Claude does not last forever. FORGE warns from ten days before the end: with a notice, in the usage card and under **Settings > Usage**. Click **Sign in again** there and no run fails.",
          "If it has already expired, the window **Claude sign-in expired** opens.",
          {
            steps: ["Sign in again in this window.", "Send the rejected message once more."],
          },
        ],
      },
    },
    {
      id: "settings",
      de: {
        title: "Modell, Aufwand und Programmpfad",
        keywords: "standardmodell denkaufwand subagenten effort pfad zur claude-cli claude path eigene installation homebrew npm winget opus sonnet haiku voreinstellung",
        body: [
          "Klappe die Karte von Claude Code unter **Einstellungen > Anbieter** mit dem Pfeil auf.",
          {
            head: ["Einstellung", "Wirkung"],
            rows: [
              ["**Modell**", "Gilt für neue Sessions, wenn das Projekt kein eigenes hat."],
              ["**Aufwand**", "Wie gründlich die KI nachdenkt. Höher ist genauer, aber langsamer und verbraucht mehr vom Abo."],
              ["**Denkaufwand der Subagenten**", "Gilt für Subagenten ohne eigene Angabe, ab dem nächsten Start einer Session."],
              ["**Pfad zur Claude-CLI**", "Leer lassen: FORGE sucht Claude Code selbst. Trage nur etwas ein, wenn du eine bestimmte Installation willst."],
            ],
          },
          "Sucht FORGE selbst, nimmt es zuerst die Fassung aus dem offiziellen Installer, dann `claude` aus dem PATH.",
        ],
      },
      en: {
        title: "Model, effort and program path",
        keywords: "default model thinking effort subagents path to the claude cli claude path own installation homebrew npm winget opus sonnet haiku preset",
        body: [
          "Open the card of Claude Code under **Settings > Providers** with the arrow.",
          {
            head: ["Setting", "Effect"],
            rows: [
              ["**Model**", "Applies to new sessions unless the project has its own."],
              ["**Effort**", "How thoroughly the AI thinks. Higher is more accurate, but slower and uses more of your subscription."],
              ["**Subagent thinking effort**", "Applies to subagents that name no effort of their own, from the next start of a session."],
              ["**Path to the Claude CLI**", "Leave empty: FORGE finds Claude Code itself. Only enter something if you want a certain installation."],
            ],
          },
          "When FORGE looks for it, it first takes the copy from the official installer, then `claude` from the PATH.",
        ],
      },
    },
    {
      id: "updates",
      de: {
        title: "Claude Code aktualisieren",
        keywords: "claude update neue version paketmanager homebrew npm ließ sich nicht aktualisieren wird von einem paketmanager verwaltet neues modell fehlt",
        body: [
          "FORGE aktualisiert Claude Code beim Start. Erscheint später eine neue Version, zeigt die Nutzungskarte unten in der Seitenleiste einen Knopf zum Installieren. Offene Sessions nutzen die neue Version nach einem Neustart.",
          "Eine Installation aus Homebrew oder npm kann FORGE nicht immer aktualisieren. Lass dann das Feld **Pfad zur Claude-CLI** leer und installiere Claude Code über FORGE. Diese Fassung hält FORGE aktuell.",
        ],
      },
      en: {
        title: "Update Claude Code",
        keywords: "claude update new version package manager homebrew npm could not be updated managed by a package manager new model missing",
        body: [
          "FORGE updates Claude Code at startup. If a new version comes out later, the usage card at the bottom of the sidebar shows a button to install it. Open sessions use the new version after a restart.",
          "FORGE cannot always update an installation from Homebrew or npm. In that case leave the field **Path to the Claude CLI** empty and install Claude Code through FORGE. FORGE keeps that copy up to date.",
        ],
      },
    },
  ],
});
