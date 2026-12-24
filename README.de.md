<a href="README.md"><img src=".github/assets/flags/gb.svg" height="14" alt=""> English</a> · <img src=".github/assets/flags/de.svg" height="14" alt=""> Deutsch

<p align="center">
  <img src=".github/assets/banner.webp" alt="FORGE: Eine Desktop-App für Claude Code, Codex und Antigravity" width="100%">
</p>

<p align="center">
  <a href="https://github.com/vanturis/forge/releases/latest"><img src="https://img.shields.io/github/v/tag/vanturis/forge?sort=semver&filter=!*-dev&style=for-the-badge&label=Version&color=f97316" alt="Neueste Version"></a>
  <a href="https://github.com/vanturis/forge/releases/latest"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fforge.vanturis.de%2Fapi%2Fv1%2Fdownloads&query=%24.downloads&label=Downloads&style=for-the-badge&color=21262e" alt="Downloads des Installers"></a>
  <a href="LICENSE.md"><img src="https://img.shields.io/badge/Lizenz-AGPL--3.0-21262e?style=for-the-badge" alt="Lizenz AGPL-3.0"></a>
  <a href="https://forge.vanturis.de/stats"><img src="https://img.shields.io/badge/FORGE-in%20Zahlen-21262e?style=for-the-badge&logo=googleanalytics&logoColor=white" alt="FORGE in Zahlen"></a>
  <a href="#gebaut-mit-claude-code"><img src="https://img.shields.io/badge/Gebaut%20mit-Claude%20Code-d97757?style=for-the-badge&logo=claude&logoColor=white" alt="Gebaut mit Claude Code"></a>
</p>

<p align="center">
  <b>FORGE</b> startet Claude Code, Codex und Antigravity in deinen Projekten, zeigt die Antworten live, fragt Freigaben ab<br>
  und bringt Git, Agenten, Vorschau und Projektwissen in ein Fenster.<br>
  Mit deinem eigenen Konto bei Claude, ChatGPT oder Google, ohne API-Schlüssel. <a href="#gebaut-mit-claude-code">Gebaut mit Claude Code</a>.
</p>

<p align="center">
  <a href="https://forge.vanturis.de/download"><img src="https://img.shields.io/badge/Download-Windows%20%7C%20macOS%20%7C%20Linux-f97316?style=for-the-badge" alt="Download für Windows, macOS und Linux" height="42"></a>
  &nbsp;
  <a href="https://buy.stripe.com/9B64gBc4e5j80vg1WxbV600"><img src="https://img.shields.io/badge/FORGE-unterst%C3%BCtzen-e11d48?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="FORGE unterstützen" height="42"></a>
</p>

<p align="center">
  <a href="#was-forge-kann">Funktionen</a> ·
  <a href="#so-funktioniert-es">So funktioniert es</a> ·
  <a href="#gebaut-mit-claude-code">Gebaut mit Claude Code</a> ·
  <a href="#installation">Installation</a> ·
  <a href="#datenschutz">Datenschutz</a> ·
  <a href="#unterstützen">Unterstützen</a> ·
  <a href="#entwickeln">Entwickeln</a>
</p>

<p align="center">
  <img src=".github/assets/tour.gif" alt="Ein Rundgang durch FORGE: die Startseite mit einer Anfrage, die auf Freigabe wartet, Projekte, eine Session, in der Claude einen Preisumschalter in eine Webseite einbaut, mit Screenshots prüft und von Codex gegenlesen lässt, Git-Ansicht, Dev-Server, Projektwissen, eine Session von Claude und eine von Codex nebeneinander, Suche, Anbieter und Farbschemata" width="100%">
  <br>
  <sub>Ein Auftrag vom Prompt bis zum Commit: Claude baut einen Preisumschalter ein und prüft ihn in der laufenden Seite, Codex liest gegen, FORGE committet das Ergebnis. Danach Git, Dev-Server, Projektwissen, geteilte Ansicht mit Codex, Suche, Anbieter und Farbschemata.</sub>
</p>

---

## Was FORGE kann

<table>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/assets/screenshots/start.webp" alt="Startseite: ein Befehl von Codex wartet auf Freigabe, ein Dev-Server läuft, darunter zuletzt bearbeitete Sessions">
      <br><b>Sehen, was auf dich wartet</b><br>
      Die Startseite sammelt die offenen Anfragen aller Sessions. Du erlaubst sie dort oder lehnst sie ab, ohne den Chat zu öffnen.
    </td>
    <td width="50%" valign="top">
      <img src=".github/assets/screenshots/session.webp" alt="Eine Session: Claude meldet das Ergebnis mit Tabelle und dem, was Codex beim Gegenlesen fand, FORGE hat die Änderung committet">
      <br><b>Jeden Schritt verfolgen</b><br>
      Werkzeugaufrufe, Screenshots, Antwort und Commit stehen in einem Verlauf. Modell und Effort wechselst du über einen Knopf.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/assets/screenshots/split.webp" alt="Geteilte Ansicht: eine Session von Claude Code und eine von Codex nebeneinander, Codex fragt nach einer Freigabe">
      <br><b>An mehreren Dingen gleichzeitig arbeiten</b><br>
      Die geteilte Ansicht zeigt Sessions nebeneinander, auch aus verschiedenen Projekten und mit verschiedenen Anbietern.
    </td>
    <td width="50%" valign="top">
      <img src=".github/assets/screenshots/git.webp" alt="Git-Ansicht: links der Verlauf, rechts ein Commit mit Dateien und Diff">
      <br><b>Das Ergebnis prüfen</b><br>
      Verlauf, Änderungen, Branches und Diffs gehören zum Projekt. Commit-Nachrichten schreibt die KI.
    </td>
  </tr>
</table>

<p align="center">
  <img src=".github/assets/screenshots/providers.webp" alt="Einstellungen, Anbieter: Claude Code, Antigravity und Codex mit Anmeldung, Version und genutzten Limits, darüber, wer neue Sessions führt" width="75%">
  <br>
  <sub>Claude Code, Codex und Antigravity: Melde dich an, wo du ein Konto hast, und wähle, wer neue Sessions führt.</sub>
</p>

### Mit der KI arbeiten

- **Sessions:** Streaming, Werkzeug-Karten, Freigaben, Plan-Modus und Rückfragen. Mit `@Projektname` verweist du auf ein anderes Projekt: Die KI bekommt dessen Ordner und liest dort.
- **Parallele Agenten:** Jeder Agent arbeitet in einem eigenen Git-Worktree auf eigenem Branch. Fertige Arbeit führt FORGE auf Wunsch automatisch zusammen.
- **Prompt-Vorlagen:** Vorlagen für wiederkehrende Aufträge mit Feldern zum Ausfüllen, vorgeschlagen beim Tippen von `#`. Aus wiederholten Nachrichten kann FORGE Vorlagen selbst lernen.
- **Diktat und Bilder:** Ins Eingabefeld diktieren, mit der Spracheingabe von Claude. Einen Screenshot mit Strg+V einfügen, er geht mit der Nachricht mit.
- **Codex und Antigravity:** Neben Claude Code kann auch Codex (OpenAI) oder Antigravity (Google) eine Session führen, mit deinem eigenen Konto und ohne API-Key. Wer führt, welches Modell und wie gründlich es nachdenkt, wählst du vor dem Start in einem Menü. Alle nutzen dasselbe FORGE: Freigaben, Sperrliste, Plan-Modus, Rückfragen, parallele Agenten, Projektwissen, Vorschau, Zurückspulen, Verzweigen und Slash-Befehle.
- **Arbeit weitergeben:** Schreib „Bau das mit Codex GPT-6-Luna und das Bild mit Gemini“, und wer die Session führt, gibt jedem seinen Teil, beides gleichzeitig. Das geht in jede Richtung, auch Codex kann Arbeit an Claude Code geben. FORGE färbt Anbieter und Modell beim Tippen ein, schlägt Modelle vor und zeigt live, was jeder tut und welche Zeilen er geändert hat. Bilder öffnest du mit einem Klick groß.
- **Temporärer Chat und Chat-Fenster:** Ein temporärer Chat braucht kein Projekt und wird nach 30 Tagen gelöscht. Jede Session lässt sich in ein eigenes Fenster lösen und im Vordergrund halten.

### Code und Projekte

- **Git:** Diffs, Commits nur der ausgewählten Dateien, Branches, Push und Pull, Pull Requests.
- **Vorschau und Dev-Tools:** Dev-Server, lokale PostgreSQL-Testdatenbank und Screenshots der Web-App, die die KI selbst ansehen kann.
- **Projektwissen:** Abläufe, Entscheidungen und Stolperfallen, die jede Session beim Start bekommt. Sie liegen als Markdown im Repository. Veraltetes erkennt FORGE selbst.
- **Erweiterungen:** MCP-Server, Skills, Plugins und Hooks, mit eigenem Menü für Claude Code, Codex und Antigravity.

### Kontrolle und Überblick

- **Rechteprofile:** Safe fragt bei jeder Anfrage, Balanced erlaubt Dateiänderungen im Projekt, Auto überlässt die Entscheidung dem Klassifikator von Claude Code, Autonomous fragt nicht nach. Neue Projekte starten in Autonomous. Das änderst du je Projekt oder als Standard.
- **Sperrliste:** blockiert gefährliche Befehle wie einen Force-Push oder Hard-Reset in jedem Profil, auch in Autonomous. Die Regeln legst du in den Einstellungen fest.
- **Abos im Blick:** Abo und Limits von Claude, ChatGPT und Google an einer Stelle, bei Claude mit Prognose. Ein Klick auf das Logo unten links wechselt zwischen ihnen. Dazu ein Tagesbericht mit Tokens, Commits und Agenten.
- **Suche:** Strg+K findet Aktionen, Einstellungen, Projekte, Sessions, Dateien und Text aus Unterhaltungen.

### Auf anderen Geräten und in deinen Farben

- **Dein Handy:** Mit eingeschalteter Remote-Steuerung erscheint jede laufende Session in der App ihres Anbieters: Claude, ChatGPT für Codex, Antigravity. Du liest dort mit und schreibst weiter, die Sperrliste von FORGE gilt auch dort. ChatGPT verlangt dafür eine Zwei-Faktor-Anmeldung und einmal einen Kopplungscode.
- **Telefon (optional):** FORGE anrufen und per Sprache steuern (SIP).
- **Sync (optional):** verschlüsselt über ein privates GitHub-Repository auf mehreren PCs.
- **Backup:** sichert Einstellungen, Projektliste, Telefon, die Konfiguration von Claude Code, Codex und Antigravity sowie Vorlagen und stellt sie wieder her. Chatverläufe und Anmeldungen gehören nicht dazu.
- **Design:** neun Farbschemata, eigene Farben und ein weichgezeichneter Fensterhintergrund (Windows 11).

<p align="center">
  <img src=".github/assets/screenshots/design.webp" alt="Einstellungen, Design: die Farbschemata FORGE, Gruvbox, Vampire, Nord, Tokyo Night, Catppuccin, Solarized, Everforest und Rosé Pine" width="75%">
</p>

## So funktioniert es

FORGE ersetzt Claude Code, Codex und Antigravity nicht, sondern startet sie. Die Arbeit machen die offiziellen
Programme auf deinem Rechner, mit deiner Anmeldung. Von FORGE kommen das Fenster, die Freigaben, die Sperrliste und die Werkzeuge
drumherum.

```mermaid
flowchart LR
  UI["FORGE-Fenster<br>Tauri, React"] <--> SC["Sidecar<br>Node.js"]
  SC <-->|Claude Agent SDK| CC["Claude Code<br>dein Abo"]
  SC <-->|app-server, ACP| CX["Codex, Antigravity<br>dein Konto"]
  SC <--> GIT["Git und GitHub CLI<br>Worktrees für Agenten"]
  SC <--> DB[("SQLite<br>auf deinem Rechner")]
```

`CLAUDE.md`, `AGENTS.md` und die Einstellungen jedes Programms gelten wie gewohnt. Mehr dazu in der
[Architektur](docs/ARCHITECTURE.de.md).

## Gebaut mit Claude Code

FORGE ist mit Claude Code gebaut. Es schreibt Code, Tests und
Dokumentation, auch diese README. Vanturis entscheidet, was gebaut wird, und verantwortet das Ergebnis. Das sagen wir
offen, und du kannst es im Repository nachsehen:

- **Commits:** Mehr als 200 [Commits](https://github.com/vanturis/forge/commits/main) nennen Claude als Mitautor
  (`Co-Authored-By: Claude`). Commits, die FORGE selbst macht, tragen diese Zeile nicht.
- **FORGE baut FORGE:** Wir entwickeln FORGE in FORGE. Branches mit dem Namen `agent/…` im Verlauf stammen von den
  parallelen Agenten.
- **Projektwissen:** In [`.forge/knowledge`](.forge/knowledge) stehen Entscheidungen und Stolperfallen, die Claude beim
  Arbeiten festgehalten hat und in späteren Sessions wieder liest.
- **Regeln:** [`CLAUDE.md`](CLAUDE.md) enthält die Regeln, nach denen Claude in diesem Projekt arbeitet.
- **Screenshots:** Die Bilder auf dieser Seite zeigen echte Sessions in Demoprojekten. Aufgenommen hat sie Claude Code.

Code von einer KI muss geprüft werden wie jeder andere. Linting und strenge Typprüfung laufen vor jedem Release, die
Tests laufen bei Pull Requests unter Windows, macOS und Linux. Was FORGE auf deinem Rechner darf, steht im
[Sicherheitskonzept](docs/SECURITY.de.md). Wenn du einen Fehler findest,
[melde ihn bitte als Issue](https://github.com/vanturis/forge/issues/new/choose).

## Installation

**[forge.vanturis.de/download](https://forge.vanturis.de/download)** wählt den passenden Installer für dein
System. Unter Windows startet der Download von FORGE Setup sofort, unter macOS und Linux zeigt die Seite den
Befehl zum Installieren. Beide Installer bleiben für jede Version dieselben: Sie holen die neueste Version von
GitHub und prüfen sie.

### Windows

1. Lade **[FORGE-Setup.exe](https://forge.vanturis.de/download)** herunter (etwa 5 MB).
2. Starte sie. FORGE Setup sucht die neueste Version auf GitHub, lädt sie herunter (etwa 110 MB), prüft ihre
   Signatur und installiert sie. Solange FORGE neu ist, kann Windows eine SmartScreen-Warnung zeigen: auf
   **Weitere Informationen** und dann **Trotzdem ausführen** klicken.
3. Beim ersten Start wählst du die Sprache. Danach führt dich ein Assistent durch die Anmeldung bei deinem
   Anbieter und, wenn du willst, bei GitHub.

**Voraussetzungen:** Windows 10 oder 11 (x64) und ein Konto bei mindestens einem Anbieter: ein Claude-Abo mit Zugang
zu Claude Code (zum Beispiel Pro oder Max), ein ChatGPT-Konto für Codex oder ein Google-Konto für Antigravity. Node.js,
Git, die GitHub CLI und Python bringt der Installer mit. Fehlt das Programm deines Anbieters, installiert FORGE es über
dessen offiziellen Installer.

### macOS

1. Öffne das Terminal und führe aus:

   ```sh
   curl -fsSL https://forge.vanturis.de/install.sh | sh
   ```

   Das Skript ([scripts/install.sh](scripts/install.sh)) nimmt aus dem neuesten Release die Version für Apple
   Silicon oder Intel, prüft ihre SHA-256-Prüfsumme, legt FORGE in **Programme** (oder `~/Applications`) und
   startet es. So installiert, blockiert macOS den ersten Start nicht.
2. macOS fragt nach der Berechtigung für das **Mikrofon**, wenn du das Diktat zum ersten Mal nutzt. Hast du abgelehnt,
   erlaube es FORGE später unter Systemeinstellungen > Datenschutz & Sicherheit.

<details>
<summary>Ohne Terminal: die dmg</summary>

Lade `FORGE_<Version>_darwin-arm64.dmg` (Apple Silicon) oder `FORGE_<Version>_darwin-x64.dmg` (Intel) von
[forge.vanturis.de/download](https://forge.vanturis.de/download), öffne sie und zieh FORGE in **Programme**. Starte
es von dort: Nur in diesem Ordner kann FORGE sich selbst aktualisieren. FORGE ist nicht von Apple notarisiert
(dafür fehlt ein Apple-Entwicklerkonto). Darum blockiert macOS den ersten Start einer heruntergeladenen dmg: FORGE
einmal starten, dann **Systemeinstellungen > Datenschutz & Sicherheit** öffnen und auf **Dennoch öffnen** klicken,
oder im Terminal `xattr -dr com.apple.quarantine /Applications/FORGE.app`. Das ist nur einmal nötig, Updates fragen
nicht wieder.
</details>

**Voraussetzungen:** macOS 13.5 oder neuer, ein Claude-Abo wie oben sowie `git` und `python3`. Beide kommen mit
den Xcode Command Line Tools (`xcode-select --install`; macOS bietet sie beim ersten Aufruf von `git` an) oder über
Homebrew. Node.js und die GitHub CLI bringt FORGE mit.

### Linux

Im Terminal ausführen:

```sh
curl -fsSL https://forge.vanturis.de/install.sh | sh
```

Das Skript lädt das AppImage des neuesten Releases, prüft seine SHA-256-Prüfsumme und installiert es als
`~/.local/bin/forge` mit Eintrag im Anwendungsmenü. Das AppImage aktualisiert FORGE selbst. AppImages brauchen
FUSE 2 (`sudo apt install libfuse2t64`, auf älterem Ubuntu `libfuse2`); ohne startet FORGE trotzdem, nur langsamer.

Von Hand, über [forge.vanturis.de/download](https://forge.vanturis.de/download):

- **AppImage** (jede Distribution): `FORGE_<Version>_linux-x64.AppImage` laden, dann
  `chmod +x FORGE_<Version>_linux-x64.AppImage` und starten.
- **deb** (Debian, Ubuntu und Ableger): `sudo apt install ./FORGE_<Version>_linux-x64.deb`. FORGE meldet neue
  Versionen, installiert werden sie auf demselben Weg.

**Voraussetzungen:** x64 mit glibc 2.35 oder neuer (zum Beispiel Ubuntu 22.04, Debian 12, Fedora 36), WebKitGTK 4.1
(`libwebkit2gtk-4.1-0`, das deb-Paket installiert es mit), `git` und `python3` aus deiner Distribution und ein
Claude-Abo wie oben. Node.js und die GitHub CLI bringt FORGE mit.

**Sprache:** FORGE gibt es auf Englisch und Deutsch. Die Sprache wählst du beim ersten Start, später kannst du
sie in den Einstellungen ändern.

<details>
<summary>Welche Datei ist die richtige?</summary>

FORGE Setup ist für jede Version dieselbe Datei. Ohne Setup gilt: Nicht jedes Release hat einen Installer. „Latest“ zeigt immer auf das neueste Release mit Installer. Ältere
Installer heißen `FORGE_<Version>_<Laufzeit>_x64-setup.exe`. Die Dateien `FORGE_<Version>_update_<Laufzeit>.zip`
sind nur für Updates bestehender Installationen und reichen für eine Neuinstallation nicht. Die Datei
`FORGE_<Version>.sig` braucht FORGE selbst zum Prüfen der Updates (Releases bis 0.1.101 haben je Datei eine `.sig`
und eine `.runtime`-Datei).

macOS und Linux: Die Dateien `.dmg`, `.AppImage` und `.deb` sind zum Installieren. `FORGE_<Version>_darwin-*.app.tar.gz`
ist das Update für installierte Macs, `FORGE_<Version>_<Plattform>.sig` enthält die Signaturen der Dateien dieser
Plattform. Diese Dateien kommen etwas später als die Windows-Dateien ins Release.
</details>

**Updates** holt FORGE selbst: kurz nach dem Start und danach alle 30 Minuten. Du siehst die Änderungen und
installierst mit einem Klick. Jedes Update ist signiert, FORGE prüft die Signatur vor der Installation.

## Datenschutz

Projekte, Chatverläufe und Einstellungen bleiben auf deinem Rechner: unter Windows in `%APPDATA%\forge`,
unter macOS in `~/Library/Application Support/forge` und unter Linux in `~/.config/forge` (bzw. `$XDG_CONFIG_HOME/forge`).

- **Anonyme Nutzungsstatistik (standardmäßig an):** FORGE weist nach der Einrichtung einmal darauf hin und
  lässt dich sie ausschalten. Die Gesamtzahlen zeigen uns, wie FORGE genutzt wird.
  Eingeschaltet gehen alle 5 Minuten Summen an [forge.vanturis.de](https://forge.vanturis.de): eine
  zufällige Kennung der Installation, Version von FORGE und vom Betriebssystem, die Sprache der Oberfläche, die Art der Abos bei Claude und ChatGPT (z. B. Max oder Plus)
  und Zählerstände wie Durchläufe je Anbieter, Tokens je Modell, geschätzte API-Kosten von Claude, Sessions, Werkzeugaufrufe, Commits durch
  FORGE, Projekte, Agenten und die Dauer der Telefonate. Keine Inhalte, keine Projektnamen, keine Pfade, keine
  IP-Adressen. Ein- und ausschalten unter Einstellungen > Über
  FORGE > Datenschutz; beim Ausschalten löscht FORGE die gesendeten Daten beim Dienst.
- **Anthropic:** Claude Code schickt deine Prompts und den Projektkontext mit deinem eigenen Konto an Anthropic.
  FORGE liest keine Zugangsdaten.

<details>
<summary>Alle Verbindungen im Detail</summary>

- **Claude Code installieren und aktualisieren:** Fehlt Claude Code, lädt FORGE den offiziellen Installer von
  `claude.ai`. Für den Hinweis auf neue Versionen liest FORGE die Versionsnummer von `downloads.claude.ai`.
  Beim Start bringt FORGE Claude Code und die installierten Programme der anderen Anbieter auf den neuesten Stand und zeigt für jedes das Ergebnis.
- **Hilfsaufgaben:** Commit-Nachrichten, Sessiontitel und der Changelog im Update-Fenster laufen ebenfalls über
  dein Claude-Konto, oder über Codex oder Antigravity, wenn du das wählst oder Claude nicht nutzt.
- **Telefon (optional, standardmäßig aus):** Gesprächsaudio geht je nach Einstellung an Google (Gemini) oder an
  OpenAI, jeweils mit deinen eigenen API-Schlüsseln. Die SIP-Verbindung läuft zu deiner Telefonanlage bzw.
  deinem SIP-Anbieter.
- **Andere KI-Anbieter (optional, standardmäßig aus):** Führen Antigravity oder Codex eine Session, bekommen sie
  Arbeit aus einer oder schreiben sie kurze Texte, gehen deine Nachrichten, der Auftrag und die Projektdateien, die sie lesen, an Google oder OpenAI,
  mit deinem eigenen Konto dort. Sind sie installiert, aktualisiert FORGE ihre Programme beim Start.
- **GitHub:** Updates und Profilbilder in Commits kommen von GitHub. Die Synchronisierung (optional) legt deine
  FORGE-Daten verschlüsselt in einem privaten Repository deines GitHub-Kontos ab. Alle anderen GitHub-Funktionen
  laufen mit deinem eigenen Konto über die GitHub CLI.
- **npm-Registry:** Startest du in den Dev-Tools zum ersten Mal eine Test-Datenbank, lädt FORGE PostgreSQL einmalig
  als npm-Paket für dein System (zum Beispiel `@embedded-postgres/windows-x64` oder
  `@embedded-postgres/darwin-arm64`) von `registry.npmjs.org`.
- **Nutzungsstatistik (standardmäßig an, abschaltbar):** Zum Schutz vor Missbrauch
  hält der Dienst nur einen gesalzenen Hash der IP-Adresse im Arbeitsspeicher, längstens einen Tag. Die
  Gesamtzahlen aller Nutzer sind auf [forge.vanturis.de/stats](https://forge.vanturis.de/stats) öffentlich.

Mehr in der [Datenschutzerklärung von Vanturis](https://vanturis.de/datenschutz).
</details>

## Unterstützen

<a href="https://buy.stripe.com/9B64gBc4e5j80vg1WxbV600"><img src="https://img.shields.io/badge/FORGE-unterst%C3%BCtzen-e11d48?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="FORGE unterstützen"></a>

Wenn dir FORGE hilft, freuen wir uns über einen freiwilligen Beitrag. Den Betrag wählst du selbst. Das Geld geht
an die Vanturis UG (haftungsbeschränkt), die FORGE entwickelt. Sie ist nicht gemeinnützig, eine
Spendenquittung gibt es deshalb nicht.

- **Vorschläge und Fehler:** [neues Issue auf GitHub](https://github.com/vanturis/forge/issues/new/choose), gern auf Deutsch oder Englisch. Bei
  Fehlern helfen die FORGE-Version und die Angaben aus Einstellungen > Über FORGE > Diagnose.
- **Sicherheitslücken** bitte nicht als Issue melden, sondern wie in [SECURITY.de.md](SECURITY.de.md) beschrieben.
- **Mitmachen:** Beiträge sind willkommen, siehe [CONTRIBUTING.de.md](CONTRIBUTING.de.md).

## Lizenz

FORGE ist ein Open-Source-Produkt der [Vanturis UG (haftungsbeschränkt)](https://vanturis.de) unter der
[GNU Affero General Public License, Version 3](LICENSE.md) (AGPL-3.0-only).

- Nutzen, ändern und weitergeben ist frei, auch beruflich und in Firmen.
- Wer eine veränderte Fassung weitergibt oder als Dienst über ein Netzwerk anbietet, muss deren Quellcode unter
  der AGPL offenlegen.
- Für die Kombination mit der Claude-Agent-SDK und Claude Code von Anthropic gilt eine Zusatzerlaubnis nach
  Abschnitt 7 der AGPL, siehe [NOTICE](NOTICE).
- Eine kommerzielle Lizenz ohne die Pflichten der AGPL gibt es bei [Vanturis](https://vanturis.de).

Mitgelieferte Software von Drittanbietern und ihre Lizenzen: [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)
und [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Entwickeln

FORGE ist ein pnpm-Monorepo:

| Ordner | Inhalt |
|---|---|
| `apps/desktop` | Tauri-App (Rust) mit React-Oberfläche |
| `apps/installer` | FORGE Setup: Online-Installer, der die neueste Version von GitHub lädt (Tauri, eigenständig) |
| `packages/sidecar` | Node-Prozess, der Claude Code, Git, Telefon und Datenbank steuert |
| `packages/protocol` | gemeinsame Typen und RPC-Methoden (Zod) |
| `services/stats` | Statistik-Dienst hinter forge.vanturis.de (Next.js, eigenständig) |

<details>
<summary>Werkzeuge und Befehle</summary>

| Werkzeug | Version |
|---|---|
| Node.js | 22.13 oder neuer |
| pnpm | 10.x |
| Rust und Cargo | stable (unter Windows MSVC) |
| Visual Studio Build Tools | 2022, Workload „C++ Build Tools“ (nur Windows) |

Unter macOS braucht es die Xcode Command Line Tools, unter Linux die Systembibliotheken aus
`.github/workflows/ci.yml` (WebKitGTK 4.1 und weitere). Unter Windows:

```powershell
winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
winget install Rustlang.Rustup
```

```bash
pnpm install
pnpm dev              # baut den Sidecar und startet die App (Tauri dev)
pnpm lint             # ESLint über alle Pakete
pnpm typecheck        # TypeScript strict für protocol, sidecar und desktop
pnpm test             # Unit- und Integrationstests ohne echte Claude-Aufrufe
pnpm test:e2e         # E2E mit echter Claude-Session (verbraucht etwas Abo-Kontingent)
pnpm build            # Release mit Installer (lädt beim ersten Mal die mitgelieferte Laufzeit)
pnpm prepare:runtime  # nur die mitgelieferte Laufzeit vorbereiten
pnpm notices          # THIRD_PARTY_NOTICES.md neu erzeugen (nach Änderungen an Abhängigkeiten)
```

Umgebungsvariablen für Sonderfälle: `FORGE_NODE` (Pfad zu node), `FORGE_SIDECAR` (Pfad zu `sidecar.mjs`),
`FORGE_DATA_DIR` (Datenordner), `FORGE_E2E=0` (E2E überspringen), `FORGE_E2E_MODEL` (Modell für E2E).

Releases baut `.github/workflows/release.yml` jede Nacht, wenn sich `main` geändert hat (erst Windows, dann macOS
und Linux, siehe [ADR 0014](docs/adr/0014-macos-und-linux.de.md)). `.github/workflows/ci.yml` prüft Typen und Tests
auf allen drei Systemen bei Pull Requests.
</details>

Weitere Dokumentation: [Architektur](docs/ARCHITECTURE.de.md) · [Sicherheitskonzept](docs/SECURITY.de.md) ·
[Tests](docs/TESTING.de.md) · [Architekturentscheidungen](docs/adr) · Projektwissen in `.forge/knowledge/`

---

<p align="center">
  <sub>Ein Produkt der <a href="https://vanturis.de">Vanturis UG (haftungsbeschränkt)</a> · <a href="https://vanturis.de/impressum">Impressum</a> · <a href="https://vanturis.de/datenschutz">Datenschutz</a></sub><br>
  <sub>Gebaut mit <a href="https://claude.com/claude-code">Claude Code</a>. FORGE ist ein unabhängiges Projekt und nicht mit Anthropic verbunden oder von Anthropic unterstützt. Claude und Claude Code sind Marken von Anthropic, PBC. Antigravity und Codex samt Logos gehören Google und OpenAI.</sub>
</p>
