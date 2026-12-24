/**
 * What the docs search knows about words: which ones carry no meaning in a question, and which ones mean the same.
 * German and English together, because people mix them. Written without accents, as fold() leaves them.
 */

/** Words of a question that say nothing about its topic. They count only when the query has nothing else. */
export const STOPWORDS = new Set(
  `aber alle alles als also am an auch auf aus bei beim bin bitte da damit dann das dass dein deine deinen dem den denn der des die dies diese dieser doch du ein eine einem einen einer eines er es
  etwas fur geht genau gibt gibts habe haben hat hier ich ihr im immer in ins ist ja jetzt kann kannst konnen konnte man mal mein meine meinen meinem meiner mich mir mit mochte muss nach noch nun nur ob oder
  richtig sein seine sich sie sind so soll sollte sollen tun um und uns unter vom von vor wann warum was weg welche welcher welches wenn wer werde werden wie wieso will wird wo woher womit
  wozu zu zum zur zwischen machen mache mach funktioniert funktionieren sehe sehen siehe ansehen zeigen zeig gerade heute forge nicht kein keine keinen nichts
  a about am an and any are as at be been but by can cannot could did do does doesn doesnt don dont for from get gets had has have how i if in is isn isnt it its just like me my no not of on or our please
  should so some that the their then there these this to use using want was way we what when where which who why will with won wont work works working would see show you your`.split(/\s+/),
);

/** A query with one of these is about something broken: the page with solutions moves up. */
export const TROUBLE =
  /\b(nicht mehr|nicht|not|kein|keine|fehler\w*|problem\w*|kaputt|hangt|abgesturzt|absturz|sturzt|klappt|leer|warum|wieso|haengt|error|errors|fail\w*|broken|crash\w*|stuck|hang\w*|freez\w*|frozen|cannot|cant|can t|doesn|doesnt|isn|won|wont|why|issue)\b/;

/** A query with one of these wants a way to do it: sections with steps move up. */
export const HOW_TO = /\b(wie|einrichten|anleitung|schritt\w*|aktivieren|einschalten|how|setup|set up|guide|tutorial|enable|steps?)\b/;

/**
 * Words with the same meaning here. One word of a line finds the others, a little weaker than itself.
 * Only words that are interchangeable for this app: a line that is too wide makes every result vague.
 */
const GROUPS = `
handy smartphone mobiltelefon iphone android mobile unterwegs
telefon anrufen anruf telefonieren sip call calling telephone fritzbox voip
einloggen anmelden anmeldung login signin einloggt authentifizierung konto account
abmelden ausloggen logout signout
einrichten einrichtung setup konfigurieren konfiguration configure einstellen
einstellungen einstellung optionen option settings preferences konfig config
installieren installation install herunterladen download runterladen setup
deinstallieren deinstallation uninstall entfernen
loschen entfernen delete remove wegmachen verwerfen discard
umbenennen rename umbenannt
farbe farben farbschema farbschemata theme themes design aussehen look colour color scheme darkmode hintergrund
transparenz deckkraft durchsichtig opacity transparency acrylic
sprache language englisch deutsch english german ubersetzung
diktieren diktat spracheingabe mikrofon dictation dictate microphone voice sprechen
rechte berechtigung berechtigungen permission permissions rechteprofil profil freigabe freigaben erlauben erlaubnis approval approvals approve
sperrliste blockiert blockieren gesperrt sperren verboten verbieten blocklist blocked blacklist denylist guard
kosten preis price cost kostenlos gratis free bezahlen
limit limits kontingent nutzung verbrauch usage quota
token tokens verbrauch
abo subscription abonnement
bild bilder foto screenshot screenshots image images picture grafik
anhang anhange datei dateien file files attachment upload hochladen
sync synchronisieren synchronisierung synchronisation abgleich abgleichen
backup sicherung sichern wiederherstellen restore export
zuruckspulen ruckgangig rewind undo revert zurucksetzen wiederherstellen
tastenkurzel shortcut shortcuts hotkey hotkeys tastenkombination tastatur keyboard keybinding kurzbefehl
benachrichtigung benachrichtigungen notification notifications meldung meldungen hinweis
ton tone sound sounds klang
aktualisieren aktualisierung update updates upgrade version
modell modelle model models opus sonnet haiku gpt gemini
aufwand effort denkaufwand nachdenken thinking reasoning
anbieter provider providers ki ai
claude anthropic
codex openai chatgpt gpt
antigravity google gemini agy
agent agenten agents subagent parallel gleichzeitig worktree worktrees
zusammenfuhren merge mergen merged
konflikt konflikte conflict conflicts mergekonflikt
branch branches zweig
hochladen push pushen gepusht
herunterladen pull pullen fetch
committen commit commits commiten
pullrequest pr mergerequest
unterhaltung chat session sessions sitzung gesprach conversation verlauf history
vorlage vorlagen template templates textbaustein snippet
befehl befehle command commands slash slashbefehl
regel regeln rules rule anweisungen instructions memory gedachtnis
wissen projektwissen knowledge wiki notizen
erweiterung erweiterungen extension extensions plugin plugins addon
mcp connector konnektor
vorschau preview browser
entwicklungsserver devserver localhost server
datenbank database db postgres postgresql sql
datenschutz privacy dsgvo gdpr telemetrie telemetry tracking statistik
passwort password passphrase kennwort
schlussel key apikey
verschlusselt verschlusselung encryption encrypted
suche suchen search find finden
ordner verzeichnis folder directory pfad path
projekt projekte project projects repository repo repositories
gruppe gruppen group groups
umziehen verschieben move verschoben
archivieren archiv archive archived
zusammenfassen komprimieren compact kompaktieren compress kontext context
fenster window windows
vordergrund anheften pin ontop angeheftet
geteilt split nebeneinander side
bericht report tagesbericht zusammenfassung
automatisch auto automatic automatisierung automation
stoppen abbrechen anhalten stop cancel abort beenden
fortsetzen weitermachen continue resume
langsam slow performance speicher ram cpu arbeitsspeicher
fehler error problem bug kaputt absturz crash
strg ctrl cmd control
umschalt shift
eingabetaste enter return
neu new
team kollegen firma company
offline internet
wechseln umschalten switch change andern
`;

const RELATED = new Map<string, Set<string>>();
for (const line of GROUPS.trim().split("\n")) {
  const words = line.trim().split(/\s+/);
  for (const w of words) {
    const set = RELATED.get(w) ?? new Set<string>();
    for (const other of words) if (other !== w) set.add(other);
    RELATED.set(w, set);
  }
}
export const SYNONYMS: ReadonlyMap<string, ReadonlySet<string>> = RELATED;

/** Phrases whose words mean something else alone; replaced before the query is split. */
export const PHRASES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(sign|log) ?in\b/g, "login"],
  [/\b(sign|log) ?out\b/g, "logout"],
  [/\bset ?up\b/g, "setup"],
  [/\bpull ?requests?\b/g, "pullrequest"],
  [/\bapi ?keys?\b/g, "apikey"],
  [/\bapi ?schlussel\b/g, "apikey"],
  [/\bdark ?mode\b/g, "darkmode"],
  [/\bdev ?server\b/g, "devserver"],
  [/\bchat ?gpt\b/g, "chatgpt"],
  [/\banti ?gravity\b/g, "antigravity"],
  [/\bclaude ?code\b/g, "claude"],
  [/\bcloud code\b/g, "claude"],
  [/\bkodex\b/g, "codex"],
  [/\bside by side\b/g, "nebeneinander"],
  [/\balways on top\b/g, "ontop"],
  [/\bright ?click\b/g, "rechtsklick"],
];
