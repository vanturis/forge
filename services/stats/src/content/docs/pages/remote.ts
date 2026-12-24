import { definePage } from "../types";

export default definePage({
  de: {
    title: "Am Handy weiterarbeiten",
    lead: "Laufende Sessions in der Claude-, ChatGPT- oder Antigravity-App lesen und dort weiterschreiben.",
    keywords: "remote control remote-steuerung fernsteuerung mobil unterwegs smartphone iphone android app tablet",
  },
  en: {
    title: "Continue on your phone",
    lead: "Read running sessions in the Claude, ChatGPT or Antigravity app and go on writing there.",
    keywords: "remote control mobile on the go smartphone iphone android app tablet",
  },
  sections: [
    {
      id: "turn-on",
      de: {
        title: "Einschalten",
        keywords: "remote einschalten aktivieren handy verbinden wo ist der knopf handy symbol qr code ausschalten",
        body: [
          "Jede Session erscheint in der App des Anbieters, der sie führt. Nachrichten stehen auf beiden Seiten.",
          {
            steps: [
              "Öffne ein Projekt und klicke oben auf das Handy-Symbol (**Am Handy weiterarbeiten**).",
              "Klicke auf **Einschalten**. Das gilt für alle laufenden Sessions, auch in anderen Projekten.",
              "Wähle in der Liste eine Session. Darunter steht, wie du sie am Handy öffnest.",
            ],
          },
          "Über die Suche ([[Strg+K]]) geht es auch: **Remote Control einschalten**.",
          { note: "FORGE muss auf dem Rechner geöffnet bleiben. Nach einem Neustart von FORGE schaltest du die Remote-Steuerung neu ein." },
        ],
      },
      en: {
        title: "Turn it on",
        keywords: "turn on remote enable connect phone where is the button phone icon qr code turn off",
        body: [
          "Every session shows up in the app of the provider that leads it. Messages appear on both sides.",
          {
            steps: [
              "Open a project and click the phone icon at the top (**Continue on your phone**).",
              "Click **Turn on**. This applies to all running sessions, also in other projects.",
              "Choose a session in the list. Below it you see how to open it on the phone.",
            ],
          },
          "It also works through the search ([[Ctrl+K]]): **Turn on Remote Control**.",
          { note: "FORGE has to stay open on the computer. After a restart of FORGE you turn remote control on again." },
        ],
      },
    },
    {
      id: "claude",
      de: {
        title: "Claude-App",
        keywords: "claude app handy code reiter qr-code scannen claude.ai session am handy öffnen",
        body: [
          {
            steps: [
              "Schalte die Remote-Steuerung ein und wähle die Session.",
              "Scanne den QR-Code mit dem Handy. Oder öffne in der Claude-App den Bereich Code und suche die Session unter dem Namen, den FORGE neben dem Code zeigt.",
            ],
          },
          "**Im Browser öffnen** zeigt dieselbe Session im Browser.",
        ],
      },
      en: {
        title: "Claude app",
        keywords: "claude app phone code tab scan qr code claude.ai open session on phone",
        body: [
          {
            steps: [
              "Turn on remote control and choose the session.",
              "Scan the QR code with the phone. Or open Code in the Claude app and find the session under the name FORGE shows next to the code.",
            ],
          },
          "**Open in browser** shows the same session in the browser.",
        ],
      },
    },
    {
      id: "chatgpt",
      de: {
        title: "ChatGPT-App für Codex",
        keywords: "kopplungscode koppeln pairing code codex handy chatgpt zwei-faktor 2fa mfa zwei-faktor-anmeldung multi-factor authentication required computer hinzufügen code abgelaufen",
        body: [
          "ChatGPT verlangt eine Zwei-Faktor-Anmeldung und koppelt den ganzen Rechner einmal mit einem Code.",
          {
            steps: [
              "Schalte in ChatGPT unter Einstellungen, Sicherheit die Zwei-Faktor-Anmeldung ein, falls sie aus ist. Melde Codex danach unter **Einstellungen > Anbieter** ab und neu an.",
              "Starte in FORGE eine Session mit Codex und schalte die Remote-Steuerung ein.",
              "Wähle die Codex-Session in der Liste und klicke auf **Code holen**.",
              "Füge in der ChatGPT-App unter Codex einen Computer hinzu und gib den Code ein. Er gilt nur bis zur angezeigten Uhrzeit. Danach holst du dir mit **Neuer Code** einen anderen.",
            ],
          },
          "Danach findest du die Codex-Sessions dort.",
          { warn: "ChatGPT sieht alle Codex-Gespräche dieses Rechners, nicht nur die aus FORGE, und kann neue beginnen. Das gilt für jeden, der dort mit deinem Konto angemeldet ist." },
          { note: "OpenAI nennt diese Funktion experimentell." },
        ],
      },
      en: {
        title: "ChatGPT app for Codex",
        keywords: "pairing code pair codex phone chatgpt two-factor 2fa mfa two-factor sign-in multi-factor authentication required add computer code expired",
        body: [
          "ChatGPT requires two-factor sign-in and pairs the whole computer once with a code.",
          {
            steps: [
              "Turn on two-factor sign-in in ChatGPT under Settings, Security if it is off. Then sign Codex out and in again under **Settings > Providers**.",
              "Start a session with Codex in FORGE and turn on remote control.",
              "Choose the Codex session in the list and click **Get code**.",
              "Add a computer under Codex in the ChatGPT app and type in the code. It is only valid until the time shown. After that you get another one with **New code**.",
            ],
          },
          "After that you find the Codex sessions there.",
          { warn: "ChatGPT sees all Codex conversations of this computer, not only those from FORGE, and can start new ones. This applies to everyone who is signed in there with your account." },
          { note: "OpenAI calls this feature experimental." },
        ],
      },
    },
    {
      id: "antigravity",
      de: {
        title: "Antigravity-App",
        keywords: "antigravity handy gemini app google qr code session weg verschwindet wartet nichts mehr zu tun",
        body: [
          {
            steps: [
              "Schalte die Remote-Steuerung ein und wähle die Session.",
              "Warte, bis Antigravity mit seinem Durchlauf fertig ist. Erst dann geht die Session ans Handy.",
              "Öffne die Antigravity-App oder scanne den QR-Code und melde dich mit demselben Google-Konto an.",
            ],
          },
          "Schreibst du in FORGE weiter, ist die Session in der App kurz weg. Sie erscheint wieder, sobald Antigravity fertig ist.",
        ],
      },
      en: {
        title: "Antigravity app",
        keywords: "antigravity phone gemini app google qr code session gone disappears waiting nothing left to do",
        body: [
          {
            steps: [
              "Turn on remote control and choose the session.",
              "Wait until Antigravity has finished its run. Only then does the session go to the phone.",
              "Open the Antigravity app or scan the QR code and sign in with the same Google account.",
            ],
          },
          "If you go on writing in FORGE, the session is gone in the app for a moment. It comes back as soon as Antigravity is done.",
        ],
      },
    },
    {
      id: "safety",
      de: {
        title: "Was am Handy geschützt ist",
        keywords: "sicherheit sperrliste freigaben am handy erlauben wer hat zugriff rechte vom handy gefährlich",
        body: [
          {
            list: [
              "Die [Sperrliste](blocklist) gilt auch für Aufträge vom Handy.",
              "Freigaben kannst du am Rechner oder am Handy beantworten.",
              "Das Rechteprofil des Projekts gilt für Sessions aus FORGE. Für Codex-Gespräche, die du in ChatGPT neu beginnst, gilt nur die Sperrliste.",
              "Ist FORGE bei Codex oder Antigravity nicht erreichbar, lehnt es deren Aufrufe ab.",
            ],
          },
          "**Ausschalten** trennt alle Sessions vom Handy. In FORGE laufen sie weiter.",
        ],
      },
      en: {
        title: "What is protected on the phone",
        keywords: "security safety blocklist approvals allow on the phone who has access permissions from the phone dangerous",
        body: [
          {
            list: [
              "The [blocklist](blocklist) also applies to orders from the phone.",
              "You can answer approvals on the computer or on the phone.",
              "The permission profile of the project applies to sessions from FORGE. For Codex conversations you start in ChatGPT, only the blocklist applies.",
              "If Codex or Antigravity cannot reach FORGE, their calls are refused.",
            ],
          },
          "**Turn off** disconnects all sessions from the phone. They keep running in FORGE.",
        ],
      },
    },
    {
      id: "problems",
      de: {
        title: "Session erscheint nicht am Handy",
        keywords: "verbindung fehlgeschlagen session nicht zu sehen fehler remote geht nicht keine laufende session codex nicht verbunden http 403 google-konto nicht freigegeben kein code erhalten",
        body: [
          {
            head: ["Was du siehst", "Was hilft"],
            rows: [
              ["**Keine laufende Session**", "Eine Session ohne laufenden Prozess fehlt in der App. Schick ihr in FORGE eine Nachricht, dann erscheint sie."],
              ["ChatGPT verlangt eine Zwei-Faktor-Anmeldung", "Schalte sie in ChatGPT ein, melde Codex neu an und versuche es noch einmal."],
              ["Der Prozess von Codex wurde beendet", "Schalte die Remote-Steuerung aus und wieder ein."],
              ["Codex hat die Sperrliste nicht übernommen", "Ohne sie bleibt die Remote-Steuerung für Codex aus."],
              ["Für dieses Google-Konto nicht freigegeben", "Google erlaubt die Remote-Steuerung mit diesem Konto nicht."],
              ["Antigravity hat keine Verbindung gemeldet", "Prüfe das Internet und versuche es noch einmal."],
            ],
          },
          "Willst du FORGE anrufen und per Sprache steuern, lies [Telefon](phone).",
        ],
      },
      en: {
        title: "Session does not show up on the phone",
        keywords: "connection failed session not visible error remote does not work no running session codex not connected http 403 google account not available no code received",
        body: [
          {
            head: ["What you see", "What helps"],
            rows: [
              ["**No running session**", "A session without a running process is missing in the app. Send it a message in FORGE and it shows up."],
              ["ChatGPT requires two-factor sign-in", "Turn it on in ChatGPT, sign in to Codex again and try once more."],
              ["The Codex process has ended", "Turn remote control off and on again."],
              ["Codex did not accept the blocklist", "Without it, remote control stays off for Codex."],
              ["Not available for this Google account", "Google does not allow remote control with this account."],
              ["Antigravity did not report a connection", "Check your internet connection and try again."],
            ],
          },
          "If you want to call FORGE and control it by voice, read [Phone](phone).",
        ],
      },
    },
  ],
});
