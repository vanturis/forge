import { definePage } from "../types";

export default definePage({
  de: {
    title: "Telefon",
    lead: "Ruf FORGE an und steuere deine Sessions per Sprache, oder lass dich anrufen, wenn eine Session fertig ist oder dich braucht.",
    keywords: "anrufen anruf telefonieren sip voip sprachsteuerung unterwegs telefonanlage fritzbox 3cx",
  },
  en: {
    title: "Phone",
    lead: "Call FORGE and steer your sessions by voice, or get a call when a session is done or needs you.",
    keywords: "call calling sip voip voice control on the go pbx telephone telefon",
  },
  sections: [
    {
      id: "requirements",
      de: {
        title: "Was du brauchst",
        keywords: "voraussetzungen sip konto anbieter nebenstelle gemini api key openai api key kosten preis was kostet telefon",
        body: [
          "Das Telefon ist optional und standardmäßig aus. Es arbeitet über eine Telefonanlage oder einen Anbieter mit SIP.",
          {
            list: [
              "Einen SIP-Zugang für FORGE, zum Beispiel eine eigene Nebenstelle in deiner Telefonanlage: Server, Benutzer und Passwort.",
              "Eine Anlage, die SIP über UDP und Audio als G.711 (PCMA oder PCMU) kann. TLS und SRTP unterstützt FORGE noch nicht.",
              "Einen API-Schlüssel für die Sprache: von Google (Gemini) oder von OpenAI.",
              "Einen eingeschalteten Rechner, auf dem FORGE läuft.",
            ],
          },
          { warn: "Der API-Schlüssel wird über dein Konto bei Google oder OpenAI abgerechnet, nicht über dein Claude-Abo. Dazu kommen die Gesprächskosten deines Telefonanbieters." },
          "Willst du FORGE vom Handy nur schriftlich steuern, reicht die [Remote-Steuerung](remote). Sie braucht keine Telefonanlage.",
        ],
      },
      en: {
        title: "What you need",
        keywords: "requirements sip account provider extension gemini api key openai api key cost price what does the phone cost",
        body: [
          "The phone is optional and off by default. It works through a PBX or a provider with SIP.",
          {
            list: [
              "A SIP account for FORGE, for example its own extension in your PBX: server, user and password.",
              "A PBX that supports SIP over UDP and audio as G.711 (PCMA or PCMU). FORGE does not support TLS and SRTP yet.",
              "An API key for the voice: from Google (Gemini) or from OpenAI.",
              "A computer that is on and running FORGE.",
            ],
          },
          { warn: "The API key is billed through your account at Google or OpenAI, not through your Claude subscription. The call charges of your phone provider come on top." },
          "To steer FORGE from your phone in writing only, [remote control](remote) is enough. It needs no PBX.",
        ],
      },
    },
    {
      id: "setup",
      de: {
        title: "Telefon einrichten",
        keywords: "einrichtung sip zugangsdaten server port 5060 benutzer passwort einschalten anmelden an der anlage testanruf anleitung",
        body: [
          {
            steps: [
              "Lege in deiner Telefonanlage eine Nebenstelle für FORGE an.",
              "Öffne **Einstellungen > Telefon**.",
              "Trag unter **Anmeldung an der Telefonanlage (SIP)** den **Server**, den **Port** (meist 5060), **Benutzer / Nebenstelle** und das **Passwort** ein. **Anmeldename** und **SIP-Domain** brauchst du nur, wenn sie abweichen.",
              "Wähle unter **Gesprächspartner**, wer mit dir spricht, und trag den API-Schlüssel ein.",
              "Füge unter **Erlaubte Anrufer** deine Nummer hinzu. Ohne eingeschaltete Nummer nimmt FORGE keine Anrufe an.",
              "Lege unter **Steuern am Telefon** eine **PIN** fest.",
              "Klicke oben auf **Einschalten**. Steht dort, dass FORGE angemeldet ist, ruf die Nebenstelle an.",
            ],
          },
          "**Testanruf** ruft die Nummern an, die du unter **FORGE ruft diese Nummern an** eingetragen hast. Ein- und ausschalten geht auch über das Telefon-Symbol oben rechts.",
          { note: "Beim ersten Anruf fragt die Firewall von Windows oder macOS, ob Node.js Verbindungen annehmen darf. Erlaube mindestens private Netzwerke, sonst hörst du nichts. Unter Linux muss eine Firewall eingehende UDP-Pakete zulassen." },
        ],
      },
      en: {
        title: "Set up the phone",
        keywords: "setup sip credentials server port 5060 user password turn on register pbx test call guide telefon einrichten",
        body: [
          {
            steps: [
              "Create an extension for FORGE in your PBX.",
              "Open **Settings > Phone**.",
              "Under **PBX registration (SIP)** enter the **Server**, the **Port** (usually 5060), **User / extension** and the **Password**. You need **Auth username** and **SIP domain** only if they differ.",
              "Under **Conversation partner** choose who talks to you and enter the API key.",
              "Add your number under **Allowed callers**. Without a switched-on number, FORGE takes no calls.",
              "Set a **PIN** under **Control by phone**.",
              "Click **Turn on** at the top. When it says that FORGE is registered, call the extension.",
            ],
          },
          "**Test call** calls the numbers you entered under **FORGE calls these numbers**. You can also turn the phone on and off with the phone icon at the top right.",
          { note: "On the first call, the firewall of Windows or macOS asks whether Node.js may accept connections. Allow at least private networks, otherwise you hear nothing. On Linux, a firewall has to let incoming UDP packets through." },
        ],
      },
    },
    {
      id: "voice",
      de: {
        title: "Gesprächspartner und Stimme",
        keywords: "gemini live claude abo openai spracherkennung sprachausgabe stimme ändern modell kore marin unterschied",
        body: [
          {
            head: ["Wer spricht mit dir", "So arbeitet es", "Schlüssel"],
            rows: [
              ["**Gemini Live** (Standard)", "Ein Modell hört, denkt und spricht. Du kannst jederzeit dazwischenreden.", "Gemini-API-Key"],
              ["**Claude (Abo)**", "Claude führt das Gespräch über dein Abo. Hören und Sprechen übernimmt OpenAI oder Gemini.", "OpenAI- oder Gemini-API-Key"],
            ],
          },
          "Darunter wählst du die **Stimme** und bei Claude den Dienst für **Hören und Sprechen über**. Die einzelnen Modelle stehen unter **Modelle**. FORGE spricht am Telefon die Sprache, die du unter **Einstellungen > Allgemein** gewählt hast.",
          "Das Gesprächsaudio geht an den gewählten Anbieter. Passwörter und Schlüssel speichert FORGE verschlüsselt für dein Benutzerkonto.",
        ],
      },
      en: {
        title: "Conversation partner and voice",
        keywords: "gemini live claude subscription openai speech recognition speech output change voice model kore marin difference",
        body: [
          {
            head: ["Who talks to you", "How it works", "Key"],
            rows: [
              ["**Gemini Live** (default)", "One model listens, thinks and speaks. You can interrupt at any time.", "Gemini API key"],
              ["**Claude (subscription)**", "Claude leads the conversation through your subscription. OpenAI or Gemini handles listening and speaking.", "OpenAI or Gemini API key"],
            ],
          },
          "Below that you choose the **Voice** and, with Claude, the service for **Listening and speaking via**. The individual models are under **Models**. On the phone, FORGE speaks the language you chose under **Settings > General**.",
          "The call audio goes to the chosen provider. FORGE stores passwords and keys encrypted for your user account.",
        ],
      },
    },
    {
      id: "pin",
      de: {
        title: "PIN und Sicherheit",
        keywords: "pin vergessen ändern falsche pin gesperrt raute stern zugriff schutz fremde anrufer rufnummer fälschen",
        body: [
          "Die PIN hat 4 bis 8 Ziffern. Du tippst sie im Gespräch auf der Telefontastatur und bestätigst mit [[#]]. Vorher nennt FORGE keine Titel und Ergebnisse und führt keine Aufträge aus.",
          {
            list: [
              "Nach drei falschen Eingaben legt FORGE auf.",
              "Fünf falsche Eingaben einer Nummer oder zehn insgesamt innerhalb einer Stunde sperren die PIN-Eingabe für eine Stunde.",
              "Löscht ein Auftrag etwas, nennt FORGE einen Code. Erst wenn du ihn tippst und mit [[#]] bestätigst, wird gelöscht. [[*]] bricht ab.",
            ],
          },
          { warn: "Ohne **PIN zum Steuern verlangen** darf jeder mit einer erlaubten Nummer Sessions starten und Freigaben erteilen. Anrufernummern lassen sich fälschen." },
          "Hast du die PIN vergessen, trag unter **Einstellungen > Telefon** eine neue ein.",
        ],
      },
      en: {
        title: "PIN and security",
        keywords: "forgot pin change wrong pin locked hash star access protection unknown callers spoof number",
        body: [
          "The PIN has 4 to 8 digits. You type it on the phone keypad during the call and confirm with [[#]]. Before that, FORGE names no titles or results and carries out no orders.",
          {
            list: [
              "After three wrong entries, FORGE hangs up.",
              "Five wrong entries from one number, or ten in total, within an hour lock PIN entry for one hour.",
              "If an order deletes something, FORGE names a code. Only when you type it and confirm with [[#]] is anything deleted. [[*]] cancels.",
            ],
          },
          { warn: "Without **Require PIN for control**, anyone with an allowed number can start sessions and give approvals. Caller numbers can be spoofed." },
          "If you forgot the PIN, enter a new one under **Settings > Phone**.",
        ],
      },
    },
    {
      id: "commands",
      de: {
        title: "Was du sagen kannst",
        keywords: "befehle sprachbefehle beispiele was kann das telefon freigabe erteilen agent starten rückruf zurückrufen commit push",
        body: [
          "Du sprichst normal. FORGE kennt deine Sessions und Projekte und führt aus, was du möchtest.",
          {
            head: ["Thema", "Beispiel"],
            rows: [
              ["Stand", "„Wie weit ist der Warenkorb?“"],
              ["Freigabe", "„Erlaub das.“ oder „Lehn das ab, nimm lieber pnpm.“"],
              ["Auftrag", "„Starte im Projekt Shop eine neue Session: Der Login soll auch mit Passkey gehen.“"],
              ["Agenten", "„Mach das parallel als Agent.“ und später „Führ ihn zusammen.“"],
              ["Git", "„Committe alles im Shop und push es.“"],
              ["Dev-Server", "„Starte den Dev-Server neu.“"],
              ["Rückblick", "„Was ist heute passiert?“"],
              ["Limits", "„Reicht mein Limit bis zum Reset?“"],
              ["Einstellungen", "„Schalte die Töne aus.“"],
              ["Rückruf", "„Ruf mich in fünf Minuten an und sag mir, ob die Tests durch sind.“"],
            ],
          },
          "Fast alles in FORGE geht am Telefon. Nicht möglich ist, was einen Browser, eine Datei oder einen Blick auf den Bildschirm braucht: Anmeldungen, Bilder und Diffs ansehen, Hooks schreiben und das Sync-Passwort eingeben.",
          "Ein Gespräch dauert höchstens 30 Minuten. Die letzten Anrufe mit Mitschrift stehen unten in den Telefon-Einstellungen.",
        ],
      },
      en: {
        title: "What you can say",
        keywords: "commands voice commands examples what can the phone do give approval start agent call back callback commit push",
        body: [
          "You speak normally. FORGE knows your sessions and projects and does what you want.",
          {
            head: ["Topic", "Example"],
            rows: [
              ["Status", "“How far is the shopping cart?”"],
              ["Approval", "“Allow that.” or “Deny it, use pnpm instead.”"],
              ["Task", "“Start a new session in the shop project: the login should work with a passkey too.”"],
              ["Agents", "“Do that in parallel as an agent.” and later “Merge it.”"],
              ["Git", "“Commit everything in the shop and push it.”"],
              ["Dev server", "“Restart the dev server.”"],
              ["Review", "“What happened today?”"],
              ["Limits", "“Will my limit last until the reset?”"],
              ["Settings", "“Turn off the sounds.”"],
              ["Callback", "“Call me in five minutes and tell me whether the tests passed.”"],
            ],
          },
          "Almost everything in FORGE works on the phone. What needs a browser, a file or a look at the screen does not: signing in, viewing images and diffs, writing hooks and entering the sync password.",
          "A call lasts 30 minutes at most. The recent calls with their transcripts are at the bottom of the phone settings.",
        ],
      },
    },
    {
      id: "outgoing-calls",
      de: {
        title: "FORGE ruft dich an",
        keywords: "benachrichtigung anruf bekommen session fertig klingeln mehrere nummern handy zuverlässig warum ruft forge nicht an",
        body: [
          {
            steps: [
              "Füge unter **FORGE ruft diese Nummern an** eine oder mehrere Nummern hinzu.",
              "Wähle, wann FORGE anruft.",
            ],
          },
          {
            head: ["Anlass", "Anruf"],
            rows: [
              ["**Wenn eine Session fertig ist**", "nach 5 Sekunden, mit kurzer Zusammenfassung"],
              ["**Wenn die KI eine Freigabe, Antwort oder Plan-Entscheidung braucht**", "nach 15 Sekunden ohne Antwort am Rechner"],
              ["**Bei Fehlern**", "bei abgebrochenen Durchläufen, Fehlermeldungen und erreichtem Nutzungslimit"],
            ],
          },
          "Alle drei sind an. Alle eingeschalteten Nummern klingeln gleichzeitig, wer zuerst abnimmt, hat das Gespräch. Zwischen zwei Anrufen liegt mindestens eine Minute.",
          { note: "Solange du in FORGE arbeitest, bleibt das Telefon still: Das Fenster ist aktiv und du hast es in den letzten 5 Minuten benutzt." },
        ],
      },
      en: {
        title: "FORGE calls you",
        keywords: "notification get a call session done ring several numbers mobile why does forge not call",
        body: [
          {
            steps: [
              "Add one or more numbers under **FORGE calls these numbers**.",
              "Choose when FORGE calls.",
            ],
          },
          {
            head: ["Reason", "Call"],
            rows: [
              ["**When a session is done**", "after 5 seconds, with a short summary"],
              ["**When the AI needs an approval, answer or plan decision**", "after 15 seconds without a response at the computer"],
              ["**On errors**", "for aborted runs, error messages and a reached usage limit"],
            ],
          },
          "All three are on. All switched-on numbers ring at the same time, whoever answers first gets the call. There is at least one minute between two calls.",
          { note: "While you work in FORGE, the phone stays silent: the window is active and you used it in the last 5 minutes." },
        ],
      },
    },
    {
      id: "desk-phone",
      de: {
        title: "Tischtelefon (Yealink)",
        keywords: "yealink t53w tasten led display auto provision hotline abheben tischtelefon einbinden",
        body: [
          "FORGE belegt die Tasten eines Yealink-Telefons mit deinen laufenden Sessions. Getestet ist das T53W.",
          {
            steps: [
              "Schalte unter **Tischtelefon (Yealink)** den Punkt **Tischtelefon einbinden** ein.",
              "Trag die **IP des Telefons** ein. Du findest sie am Telefon unter Menü, Status. Dazu Benutzer und Passwort des Web-Logins.",
              "Kopiere die **Adresse für Auto Provision**. Sie erscheint bei eingeschaltetem Telefon.",
              "Trag sie im Telefon unter Einstellungen, Auto Provision, Server URL ein und wähle „Autoprovision Now“.",
              "Klicke in FORGE auf **Test**. Auf dem Display erscheint kurz eine Meldung.",
            ],
          },
          {
            head: ["Einstellung", "Bedeutung", "Standard"],
            rows: [
              ["**Port FORGE**", "Port, über den das Telefon FORGE erreicht", "8766"],
              ["**Session-Tasten**", "Leitungstasten für Sessions, bis zu 10", "1, 2, 3, 4"],
              ["**Tasten leeren**", "Tasten, die FORGE auf „nicht belegt“ stellt", "keine"],
              ["**Status auf dem Display**", "**Mehrere Zeilen**, **Eine Zeile** oder **Aus**", "Mehrere Zeilen"],
              ["**Abheben ruft FORGE an**", "Nach einer Sekunde wählt das Telefon FORGE. Tippst du sofort eine Nummer, telefonierst du normal.", "an"],
              ["**LEDs der Session-Tasten steuern**", "Orange blinkt: arbeitet. Rot blinkt schnell: wartet auf dich. Grün blinkt: neues Ergebnis. Grün: bereit.", "an"],
            ],
          },
        ],
      },
      en: {
        title: "Desk phone (Yealink)",
        keywords: "yealink t53w keys led display auto provision hotline pick up connect desk phone",
        body: [
          "FORGE puts your running sessions on the keys of a Yealink phone. Tested with the T53W.",
          {
            steps: [
              "Switch on **Connect desk phone** under **Desk phone (Yealink)**.",
              "Enter the **Phone IP**. You find it on the phone under Menu, Status. Add user and password of the web login.",
              "Copy the **Auto provision address**. It appears while the phone is on.",
              "Enter it on the phone under Settings, Auto Provision, Server URL and choose “Autoprovision Now”.",
              "Click **Test** in FORGE. The display briefly shows a message.",
            ],
          },
          {
            head: ["Setting", "Meaning", "Default"],
            rows: [
              ["**FORGE port**", "Port on which the phone reaches FORGE", "8766"],
              ["**Session keys**", "Line keys for sessions, up to 10", "1, 2, 3, 4"],
              ["**Clear keys**", "Keys FORGE sets to “not assigned”", "none"],
              ["**Status on the display**", "**Several lines**, **One line** or **Off**", "Several lines"],
              ["**Picking up calls FORGE**", "After one second the phone dials FORGE. Type a number right away to make a normal call.", "on"],
              ["**Control session key LEDs**", "Orange blinking: working. Red blinking fast: waiting for you. Green blinking: new result. Green: ready.", "on"],
            ],
          },
        ],
      },
    },
    {
      id: "problems",
      de: {
        title: "Probleme mit dem Telefon",
        keywords: "kein ton nicht registriert anmeldung fehlgeschlagen telefon pausiert abgewiesen besetzt anruf geht nicht funktioniert nicht registration failed",
        body: [
          {
            head: ["Problem", "Lösung"],
            rows: [
              ["Kein Ton im Gespräch", "Erlaube Node.js in der Firewall. Prüfe, ob deine Anlage G.711 ohne SRTP anbietet."],
              ["**Anmeldung fehlgeschlagen**", "Prüfe Server, Port, Benutzer und Passwort. Manche Anlagen verlangen einen abweichenden Anmeldenamen."],
              ["Telefon pausiert", "Die Anlage war 5 Minuten lang nicht erreichbar. FORGE versucht es von selbst wieder. Sofort geht es am Telefon-Symbol mit **Jetzt verbinden**."],
              ["FORGE weist deinen Anruf ab", "Deine Nummer muss unter **Erlaubte Anrufer** stehen und eingeschaltet sein. Nummern ohne Landesvorwahl gelten als deutsche. Trag andere mit `+` und Vorwahl ein."],
              ["Es ist besetzt", "FORGE führt ein Gespräch zur gleichen Zeit."],
              ["FORGE ruft nicht an", "Die Nummer muss unter **FORGE ruft diese Nummern an** eingeschaltet sein. Während du in FORGE arbeitest, klingelt es nicht."],
              ["FORGE führt nichts aus", "Ohne eingerichtete PIN ist Steuern aus, solange **PIN zum Steuern verlangen** an ist. Lege eine PIN fest."],
            ],
          },
        ],
      },
      en: {
        title: "Problems with the phone",
        keywords: "no audio no sound not registered registration failed phone paused rejected busy call does not work kein ton",
        body: [
          {
            head: ["Problem", "Solution"],
            rows: [
              ["No audio in the call", "Allow Node.js in the firewall. Check that your PBX offers G.711 without SRTP."],
              ["**Registration failed**", "Check server, port, user and password. Some PBXs need a different auth username."],
              ["Phone paused", "The PBX could not be reached for 5 minutes. FORGE tries again by itself. To connect right away, choose **Connect now** at the phone icon."],
              ["FORGE rejects your call", "Your number has to be listed under **Allowed callers** and switched on. Numbers without a country code count as German. Enter others with `+` and the country code."],
              ["The line is busy", "FORGE takes one call at a time."],
              ["FORGE does not call", "The number has to be switched on under **FORGE calls these numbers**. While you work in FORGE, it does not ring."],
              ["FORGE carries out nothing", "Without a PIN, control is off as long as **Require PIN for control** is on. Set a PIN."],
            ],
          },
        ],
      },
    },
  ],
});
