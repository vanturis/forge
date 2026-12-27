import type { Settings } from "@forge/protocol";
import type { SettingsSection } from "@/stores/ui";
import { t } from "@/i18n";

/** What there is to set, by name and search words: for the command palette and the search on the settings page. */

type BooleanSetting = { [K in keyof Settings]-?: Settings[K] extends boolean ? K : never }[keyof Settings];

/** Boolean settings the palette leaves out on purpose, with the reason. */
export const UNLISTED_SETTINGS = {
  debugLogs: "hat keinen Schalter in den Einstellungen und wird nirgends ausgewertet",
  setupDone: "merkt sich, dass der Einrichtungsassistent durch ist; den Assistenten öffnet die Aktion „Einrichtungsassistent öffnen“",
  syncAsked: "merkt sich, dass die Frage nach der Synchronisierung beantwortet ist",
  usageStatsAsked: "merkt sich, dass die Frage nach der Nutzungsstatistik beantwortet ist",
  designAsked: "merkt sich, dass der Hinweis auf die Design-Einstellungen gezeigt wurde",
} as const satisfies Partial<Record<BooleanSetting, string>>;

export type ToggleKey = Exclude<BooleanSetting, keyof typeof UNLISTED_SETTINGS>;

export const SETTING_TOGGLES: Record<ToggleKey, { label: string; section: SettingsSection; keywords?: string }> = {
  claudeEnabled: { label: t.layout.actions.toggles.claudeEnabled, section: "providers", keywords: "claude code anthropic anbieter einschalten ausschalten aktivieren deaktivieren provider enable disable" },
  enterToSend: { label: t.layout.actions.toggles.enterToSend, section: "general", keywords: "enter sendet senden zeilenumbruch tastatur send newline keyboard" },
  inlineImages: { label: t.layout.actions.toggles.inlineImages, section: "general", keywords: "bilder bild inline chat anzeigen png screenshot vorschau subagent images image inline show preview" },
  focusChat: { label: t.layout.actions.toggles.focusChat, section: "general", keywords: "fokus modus ansicht t3 code nur text ohne code einfach ruhig werkzeuge ausblenden zusammenfassen chat focus mode view plain simple hide tools diffs" },
  desktopNotifications: { label: t.layout.actions.toggles.desktopNotifications, section: "notifications", keywords: "windows desktop benachrichtigung meldung notification" },
  alwaysOnTop: { label: t.layout.actions.toggles.alwaysOnTop, section: "general", keywords: "vordergrund hauptfenster fenster immer oben anheften anpinnen always on top main window pin" },
  sounds: { label: t.layout.actions.toggles.sounds, section: "notifications", keywords: "töne ton sound sounds signal klang audio" },
  uiSounds: { label: t.layout.actions.toggles.uiSounds, section: "notifications", keywords: "töne ton oberfläche klick klicken tick wechseln senden sound sounds interface ui click audio feedback" },
  autoContinueAfterLimit: { label: t.layout.actions.toggles.autoContinueAfterLimit, section: "usage", keywords: "auto weitermachen nutzungslimit limit reset continue usage" },
  idleCompaction: { label: t.layout.actions.toggles.idleCompaction, section: "sessions", keywords: "komprimieren zusammenfassen leerlauf lange session cache tokens compact idle compaction summarize" },
  fullContextWindow: { label: t.layout.actions.toggles.fullContextWindow, section: "sessions", keywords: "kontext kontextfenster 1m million 400k komprimieren autocompact voll fenster opus sonnet context window full compact" },
  promptSuggestions: { label: t.layout.actions.toggles.promptSuggestions, section: "sessions", keywords: "vorschlag vorschläge nächste nachricht eingabefeld tab grau prompt suggestion suggestions next message ghost text" },
  autoBackgroundTasks: { label: t.layout.actions.toggles.autoBackgroundTasks, section: "sessions", keywords: "hintergrund lange aufgaben subagenten mcp aufruf task warten background long tasks subagents auto" },
  limitWarnings: { label: t.layout.actions.toggles.limitWarnings, section: "usage", keywords: "limit warnung warnungen nutzungslimit fast voll bald voll prognose hinweis abfragen nerven usage warning forecast nearly full" },
  askPushOnClose: { label: t.layout.actions.toggles.askPushOnClose, section: "general", keywords: "schließen beenden pushen push github ungepusht commit andere gerät weiterarbeiten close quit unpushed other device" },
  learnTemplates: { label: t.layout.actions.toggles.learnTemplates, section: "templates", keywords: "prompt vorlagen templates wiederkehrende nachrichten shortcuts textvorschläge selbst anlegen lernen learn automatic recurring messages suggestions" },
  knowledgeCare: { label: t.layout.actions.toggles.knowledgeCare, section: "sessions", keywords: "projektwissen wissen verweise veraltet fehlen prüfen korrigieren reparieren automatisch aufräumen project knowledge outdated references check fix repair automatic" },
  uiCompare: { label: t.layout.actions.toggles.uiCompare, section: "sessions", keywords: "screenshot vergleich vorschau dev-server ui oberfläche bild vorher nachher before after compare preview image" },
  updateChecks: { label: t.layout.actions.toggles.updateChecks, section: "updates", keywords: "update updates release version automatisch suchen check automatic" },
  usageStats: { label: t.layout.actions.toggles.usageStats, section: "about", keywords: "nutzungsstatistik statistik telemetrie datenschutz zahlen tokens anonym senden usage statistics telemetry privacy anonymous" },
  lowPower: { label: t.layout.actions.toggles.lowPower, section: "design", keywords: "sparmodus sparsam leistung langsam schwacher alter pc ruckelt ressourcen cpu gpu ram akku unschärfe animationen low power mode performance slow old computer lag battery blur animations" },
  syncEnabled: { label: t.layout.actions.toggles.syncEnabled, section: "github", keywords: "synchronisierung sync abgleich andere pc rechner repository forge-data cloud github other computers" },
};

/** Single options of the settings that are no switch; the entry opens their section. */
export const SETTING_OPTIONS: ReadonlyArray<{ id: string; label: string; section: SettingsSection; keywords?: string }> = [
  { id: "language", label: t.layout.paletteLanguageOption, section: "general", keywords: "sprache language english englisch deutsch german flagge" },
  { id: "update-channel", label: t.layout.actions.options.updateChannel, section: "updates", keywords: "update kanal channel dev branch stabil stable main vorabversion pre-release" },
  { id: "default-model", label: t.layout.actions.options.defaultModel, section: "providers", keywords: "standardmodell modell model default opus sonnet haiku" },
  { id: "default-effort", label: t.layout.actions.options.defaultEffort, section: "providers", keywords: "denkaufwand aufwand effort thinking nachdenken default" },
  { id: "subagent-effort", label: t.layout.actions.options.subagentEffort, section: "providers", keywords: "subagenten denkaufwand aufwand effort subagent agents verbrauch limit" },
  { id: "lead-agent", label: t.providers.settings.leadLabel, section: "providers", keywords: "neue sessions führt anbieter claude codex antigravity standard default leads new sessions provider" },
  { id: "small-tasks", label: t.providers.settings.smallLabel, section: "providers", keywords: "commit nachricht titel zusammenfassung kurze texte anbieter commit message title summary short texts provider" },
  { id: "default-profile", label: t.layout.actions.options.defaultProfile, section: "sessions", keywords: "profil rechte profile permission safe balanced auto mode automatisch klassifizierer classifier autonomous" },
  { id: "project-dir", label: t.layout.actions.options.projectDir, section: "general", keywords: "ordner pfad verzeichnis folder path directory projects" },
  { id: "github", label: t.layout.actions.options.github, section: "github", keywords: "github anmeldung konto login account sign in" },
  { id: "git-identity", label: t.layout.actions.options.gitIdentity, section: "github", keywords: "git name e-mail email commit autor author identity user.name user.email" },
  { id: "claude-setup", label: t.layout.actions.options.claudeSetup, section: "providers", keywords: "claude code installieren anmelden login abo update version install subscription" },
  { id: "claude-path", label: t.layout.actions.options.claudePath, section: "providers", keywords: "pfad claude cli executable programm path program" },
  { id: "idle-close", label: t.layout.actions.options.idleClose, section: "sessions", keywords: "untätige sessions claude-prozess beenden inaktiv leerlauf timeout automatisch schließen minuten stunden idle close process minutes hours" },
  { id: "bash-background", label: t.layout.actions.options.bashBackground, section: "sessions", keywords: "hintergrund befehl shell bash zeitlimit timeout dev-server build lange laufzeit minuten stunden background command time limit minutes hours" },
  { id: "long-session", label: t.layout.actions.options.longSession, section: "sessions", keywords: "lange sessions melden kontext tokens verbrauch limit warnung neue session übergabe fortsetzen long session context usage limit warning new session handoff continue" },
  { id: "providers", label: t.layout.actions.options.providers, section: "providers", keywords: "anbieter provider antigravity gemini google codex openai chatgpt gpt ki ai installieren anmelden modell install sign in model t3" },
  { id: "phone-setup", label: t.layout.actions.options.phoneSetup, section: "phone", keywords: "telefon einrichten anruf sip gemini openai stimme tischtelefon phone call voice desk phone set up" },
  { id: "phone-numbers", label: t.layout.actions.options.phoneNumbers, section: "phone", keywords: "telefonnummern nummer handy rufnummer erlaubte anrufer benachrichtigung einschalten ausschalten phone numbers mobile allowed callers notification" },
  { id: "sync-projects", label: t.layout.actions.options.syncProjects, section: "github", keywords: "projekte holen sync klonen abgleich rechner pc fetch projects clone other computers" },
  { id: "sync-passphrase", label: t.layout.actions.options.syncPassphrase, section: "github", keywords: "sync-passwort verschlüsselung schlüssel passwort vergessen github password passphrase encryption key forgot" },
  { id: "sync-local-only", label: t.layout.actions.options.syncLocalOnly, section: "github", keywords: "nur lokal out of sync nicht synchronisiert gelöscht anderer pc local only deleted removed other computer" },
  { id: "transparency", label: t.layout.actions.options.transparency, section: "design", keywords: "deckkraft transparenz transparent durchsichtig durchscheinend fenster regler opacity transparency see-through window slider" },
  { id: "sync-force", label: t.layout.actions.options.syncForce, section: "github", keywords: "sync zurücksetzen überschreiben neuester stand github reset overwrite latest hard" },
  { id: "sync-versions", label: t.layout.actions.options.syncVersions, section: "github", keywords: "versionen sync verlauf commit wiederherstellen backup versions history restore" },
  { id: "backup-restore", label: t.layout.actions.options.backupRestore, section: "backup", keywords: "backup herunterladen zurücksetzen sichern wiederherstellen export download restore" },
  { id: "global-rules", label: t.layout.actions.options.globalRules, section: "rules", keywords: "globale regeln claude.md memory anweisungen global rules instructions edit" },
  { id: "publisher", label: t.layout.actions.options.publisher, section: "about", keywords: "herausgeber vanturis firma impressum lizenz agpl open source quellcode datenschutz publisher company legal notice license source code privacy" },
  { id: "updates", label: t.layout.actions.options.updates, section: "updates", keywords: "updates version release" },
  { id: "privacy", label: t.layout.actions.options.privacy, section: "about", keywords: "datenschutz telemetrie nutzungsstatistik anonym privacy telemetry usage statistics anonymous" },
  { id: "diagnostics", label: t.layout.actions.options.diagnostics, section: "diagnostics", keywords: "diagnose system node git gh api key fehler anbieter anmeldung abo konto claude codex antigravity diagnostics error provider sign-in plan account" },
];

/** What switching saves: some switches also answer the question FORGE would otherwise ask later. */
export function togglePatch(key: ToggleKey, on: boolean): Partial<Settings> {
  if (key === "syncEnabled") return { syncEnabled: on, syncAsked: true };
  if (key === "usageStats") return { usageStats: on, usageStatsAsked: true };
  return { [key]: on };
}
