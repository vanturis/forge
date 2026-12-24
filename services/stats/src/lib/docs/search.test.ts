import { describe, expect, it } from "vitest";
import type { Locale } from "@/lib/i18n";
import { toSearchDocs } from "./entries-client";
import { docEntries } from "./entries";
import { createIndex, distance, fold, search, stem } from "./search";

const index = { de: createIndex(toSearchDocs(docEntries("de"))), en: createIndex(toSearchDocs(docEntries("en"))) };
const find = (locale: Locale, query: string) => search(index[locale], query);

/**
 * Real questions with the pages that answer them; one of them has to be among the first three results. New features:
 * add what people would type for them.
 */
const DE: [query: string, ...pages: string[]][] = [
  ["installieren", "installation"],
  ["wie installiere ich forge auf dem mac", "installation"],
  ["smartscreen", "installation", "troubleshooting"],
  ["deinstallieren", "installation"],
  ["erste schritte", "first-session", "setup"],
  ["neues projekt anlegen", "projects", "first-session"],
  ["repo klonen", "projects", "github"],
  ["sprache ändern", "interface", "settings"],
  ["sprache auf englisch umstellen", "interface", "settings"],
  ["dunkles design farben", "design"],
  ["farbschema", "design"],
  ["fenster durchsichtig machen", "design"],
  ["mehrere chats nebeneinander", "interface"],
  ["immer im vordergrund", "interface", "temporary-chat"],
  ["diktieren", "composer"],
  ["mikrofon geht nicht", "troubleshooting", "composer"],
  ["screenshot einfügen", "composer"],
  ["modell wechseln", "models"],
  ["opus", "models", "claude-code"],
  ["denkaufwand", "models"],
  ["mehrere agenten gleichzeitig", "agents"],
  ["worktree", "agents"],
  ["agent zusammenführen konflikt", "agents", "troubleshooting"],
  ["arbeit an codex geben", "delegation"],
  ["bild generieren", "delegation"],
  ["vorlagen", "templates"],
  ["chat ohne projekt", "temporary-chat"],
  ["temporärer chat", "temporary-chat"],
  ["claude anmelden", "claude-code", "setup"],
  ["anmeldung abgelaufen", "claude-code", "troubleshooting"],
  ["konto wechseln", "claude-code", "codex", "antigravity", "usage"],
  ["chatgpt konto", "codex", "remote"],
  ["gemini", "antigravity", "phone", "delegation"],
  ["limit erreicht", "usage", "troubleshooting"],
  ["tokens sparen", "usage", "sessions"],
  ["nach dem limit automatisch weitermachen", "usage"],
  ["was kostet forge", "introduction"],
  ["brauche ich einen api key", "introduction", "providers", "phone"],
  ["commit nachricht", "git", "providers"],
  ["push abgelehnt", "troubleshooting", "git"],
  ["branch löschen", "git", "blocklist"],
  ["auf alten commit zurück", "git"],
  ["pull request", "github", "git"],
  ["dev server starten", "dev-tools"],
  ["testdatenbank", "dev-tools"],
  ["umgebungsvariablen", "dev-tools"],
  ["vorher nachher bilder", "preview"],
  ["projektwissen", "knowledge"],
  ["automatisch committen", "automation"],
  ["mcp server hinzufügen", "extensions"],
  ["skills", "extensions"],
  ["hooks", "extensions"],
  ["claude.md", "rules"],
  ["globale regeln", "rules"],
  ["rechte", "permissions"],
  ["ki soll nicht immer fragen", "permissions"],
  ["freigabe", "permissions"],
  ["planmodus", "permissions", "composer"],
  ["force push verbieten", "blocklist"],
  ["befehl blockiert", "blocklist", "troubleshooting"],
  ["telemetrie ausschalten", "privacy", "settings"],
  ["wo liegen meine daten", "privacy", "installation"],
  ["dsgvo", "privacy"],
  ["backup wiederherstellen", "backup"],
  ["vom handy weiterarbeiten", "remote"],
  ["iphone", "remote"],
  ["kopplungscode", "remote"],
  ["forge anrufen", "phone"],
  ["fritzbox", "phone"],
  ["zwei computer synchronisieren", "sync"],
  ["sync passwort vergessen", "sync", "troubleshooting"],
  ["töne ausschalten", "notifications"],
  ["benachrichtigungen", "notifications"],
  ["was wurde heute gemacht", "report"],
  ["tagesbericht", "report"],
  ["tastenkürzel", "shortcuts"],
  ["strg k", "search", "shortcuts"],
  ["update klappt nicht", "troubleshooting", "updates"],
  ["entwicklungsversion", "updates"],
  ["session löschen", "sessions"],
  ["rückgängig machen", "sessions", "git", "files"],
  ["session aus dem terminal", "sessions"],
  ["forge ist langsam", "troubleshooting"],
  ["heißt forge später anders", "introduction"],
  ["fehler melden", "troubleshooting"],
];
const EN: [query: string, ...pages: string[]][] = [
  ["install on linux", "installation"],
  ["how do i sign in to claude", "claude-code", "setup"],
  ["change language", "interface", "settings"],
  ["dark theme", "design"],
  ["keyboard shortcuts", "shortcuts"],
  ["run several agents in parallel", "agents"],
  ["merge conflict", "agents", "git", "troubleshooting"],
  ["dictate", "composer"],
  ["paste an image", "composer"],
  ["undo changes", "sessions", "git", "files"],
  ["rate limit reached", "usage", "troubleshooting"],
  ["add mcp server", "extensions"],
  ["block force push", "blocklist"],
  ["permission mode", "permissions"],
  ["turn off telemetry", "privacy", "settings"],
  ["use it from my phone", "remote", "phone"],
  ["sip", "phone"],
  ["sync two computers", "sync"],
  ["test database", "dev-tools"],
  ["auto commit", "automation"],
  ["daily report", "report"],
  ["does not start", "troubleshooting"],
  ["is it free", "introduction"],
  ["switch provider", "models", "providers"],
  ["restore backup", "backup"],
];

describe("search", () => {
  it.each(DE)("de: %s", (query, ...pages) => {
    const top = find("de", query).hits.slice(0, 3).map((h) => h.doc.slug);
    expect(top.some((s) => pages.includes(s)), `${query}: ${find("de", query).hits.slice(0, 5).map((h) => h.doc.key).join(", ")}`).toBe(true);
  });

  it.each(EN)("en: %s", (query, ...pages) => {
    const top = find("en", query).hits.slice(0, 3).map((h) => h.doc.slug);
    expect(top.some((s) => pages.includes(s)), `${query}: ${find("en", query).hits.slice(0, 5).map((h) => h.doc.key).join(", ")}`).toBe(true);
  });

  it.each([
    ["telefohn", "phone"],
    ["instalieren", "installation"],
    ["tastenkürtzel", "shortcuts"],
    ["agneten", "agents"],
    ["sperliste", "blocklist"],
    ["bakcup", "backup"],
    ["benachrichtigugen", "notifications"],
  ])("corrects %s", (query, page) => {
    const r = find("de", query);
    expect(r.hits.slice(0, 3).map((h) => h.doc.slug)).toContain(page);
    expect(r.corrected).toBeTruthy();
  });

  it.each([
    ["inst", "installation"],
    ["sperr", "blocklist"],
    ["ueberblick", "introduction"],
    ["delete session", "sessions"],
    ["keyboard shortcut", "shortcuts"],
  ])("finds %s in the German docs", (query, page) => {
    expect(find("de", query).hits.slice(0, 3).map((h) => h.doc.slug)).toContain(page);
  });

  it("marks what it found and says nothing for nonsense", () => {
    const hit = find("de", "sperrliste").hits[0]!;
    expect(hit.title.some((p) => p.hit) || hit.snippet.some((p) => p.hit)).toBe(true);
    expect(find("de", "xqzvwkj").hits).toEqual([]);
    expect(find("de", "  ?! ").hits).toEqual([]);
  });
});

describe("words", () => {
  it("has one stem for the forms of a word", () => {
    for (const [a, b] of [["einrichten", "eingerichtet"], ["Einrichtung", "einrichten"], ["löschen", "gelöscht"], ["installieren", "Installation"], ["settings", "setting"], ["abgelaufen", "ablaufen"]] as const) {
      expect(stem(fold(a)), `${a} / ${b}`).toBe(stem(fold(b)));
    }
  });

  it("counts swapped letters once", () => {
    expect(distance("agneten", "agenten", 2)).toBe(1);
    expect(distance("kurz", "sehrlang", 2)).toBe(3);
  });
});
