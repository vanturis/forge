import { describe, expect, it } from "vitest";
import { forgeToolView } from "./forge-tool";

const done = (text: string) => ({ text, isError: false });

// The sidecar writes the results in the language set when the tool ran; the cards read both.
describe("forgeToolView in both languages", () => {
  it("recognizes a saved entry that overlaps", () => {
    for (const text of [
      "Gespeichert: abc (.forge/knowledge/abc.md). Überschneidet sich stark mit: x.",
      "Saved: abc (.forge/knowledge/abc.md). Overlaps heavily with: x.",
    ]) {
      const v = forgeToolView("knowledge_save", { title: "T" }, done(text));
      expect(v.tone).toBe("warning");
      expect(v.target).toEqual({ kind: "knowledge", id: "abc" });
    }
  });

  it("recognizes errors, the reached limit and an aborted interaction", () => {
    expect(forgeToolView("knowledge_read", {}, done("Error: no entry")).tone).toBe("danger");
    expect(forgeToolView("usage_status", {}, done("Limit reached. New turns fail until then.\n5 hours: 100% used")).tone).toBe("warning");
    expect(forgeToolView("usage_status", {}, done("5 Stunden: 23 % genutzt\nWoche: 40 % genutzt")).ref).toBe("23 %");
    expect(forgeToolView("usage_status", {}, done("Week: 40% used\nWeek Fable: 7% used\nSubscription: Ultra")).ref).toBe("40%");
    expect(forgeToolView("preview_screenshot", {}, done("Address: http://localhost:3000\nConsole: 2 errors")).tone).toBe("warning");
    expect(forgeToolView("preview_screenshot", {}, done("Adresse: http://localhost:3000\nKonsole: keine Meldungen")).tone).toBe("accent");
  });
});

describe("list_projects", () => {
  it("names the project that was looked up and warns when none matched", () => {
    expect(forgeToolView("list_projects", {}, done("3 andere Projekte in FORGE:\n- cento: C:\\cento"))).toMatchObject({ title: "Andere Projekte nachgeschlagen", ref: null, icon: "projects", tone: "accent" });
    expect(forgeToolView("list_projects", { name: "cento" }, done("Project cento\nFolder: C:\\cento"))).toMatchObject({ title: "Projekt nachgeschlagen", ref: "cento", tone: "accent" });
    for (const text of ["Kein Projekt „nimbus“ gefunden. Vorhanden: cento.", 'No project "nimbus" found. Available: cento.']) {
      expect(forgeToolView("list_projects", { name: "nimbus" }, done(text))).toMatchObject({ title: "Projekt nicht gefunden", tone: "warning" });
    }
  });
});

describe("dev_settings, forge_info and forge_control", () => {
  it("names the variables, never their values", () => {
    const v = forgeToolView("dev_settings", { env_set: ["API_KEY=geheim", "URL=x"], env_remove: ["ALT"] }, done("Dev-Einstellungen gespeichert.\nTest-Umgebung: aktiv"));
    expect(v).toMatchObject({ title: "Dev-Einstellungen geändert", ref: "API_KEY, URL, ALT", tone: "accent", target: { kind: "devtools", section: "env" } });
    expect(forgeToolView("dev_settings", {}, done("Dev settings:\n…")).title).toBe("Dev-Einstellungen gelesen");
  });

  it("says which part of FORGE was used and when the user declined", () => {
    expect(forgeToolView("forge_info", { area: "git", args: "{}" }, done("main, sauber"))).toMatchObject({ title: "In FORGE nachgesehen", ref: "Git" });
    expect(forgeToolView("forge_control", { area: "forge_settings", args: "{}" }, null)).toMatchObject({ title: "Bedient FORGE", ref: "Einstellungen" });
    for (const text of ["Abgelehnt: Der Nutzer hat das nicht erlaubt.", "Declined: The user did not allow this."]) expect(forgeToolView("forge_control", { area: "project" }, done(text))).toMatchObject({ title: "Von dir abgelehnt", tone: "warning" });
  });
});

describe("manage_projects and remove_project", () => {
  it("leads to the created project by the id in the result, in both languages", () => {
    for (const text of ["Projekt haproxy angelegt in Gruppe LDI.\nOrdner: D:\\Coding\\LDI\\haproxy\nProjekt-ID: p1", "Project haproxy created in group LDI.\nFolder: D:\\Coding\\LDI\\haproxy\nProject ID: p1"]) {
      expect(forgeToolView("manage_projects", { action: "create", name: "haproxy", group: "LDI" }, done(text))).toMatchObject({
        title: "Projekt angelegt",
        ref: "haproxy",
        icon: "projectAdd",
        target: { kind: "project", id: "p1" },
      });
    }
    expect(forgeToolView("manage_projects", { action: "clone", url: "vanturis/forge" }, null)).toMatchObject({ title: "Klont Repository", ref: "vanturis/forge" });
  });

  it("names unchanged projects, group actions and failures", () => {
    expect(forgeToolView("manage_projects", { action: "update", project: "cento" }, done("Nothing changed. Settings of cento: group none"))).toMatchObject({ title: "Projekt unverändert", icon: "projectEdit" });
    expect(forgeToolView("manage_projects", { action: "rename_group", group: "LDI", name: "Amt" }, done("Gruppe LDI heißt jetzt Amt (1 Projekt)."))).toMatchObject({
      title: "Gruppe umbenannt",
      ref: "LDI",
      target: { kind: "project", id: null },
    });
    expect(forgeToolView("manage_projects", { action: "import", path: "D:\\x" }, done("Fehler: Projekt existiert schon"))).toMatchObject({ title: "Projekt nicht importiert", tone: "danger", target: null });
  });

  it("shows a declined removal as a warning", () => {
    expect(forgeToolView("remove_project", { project: "alt" }, null)).toMatchObject({ title: "Entfernt Projekt", icon: "projectRemove" });
    expect(forgeToolView("remove_project", { project: "alt" }, done("Projekt alt aus FORGE entfernt. Der Ordner D:\\alt bleibt."))).toMatchObject({ title: "Projekt entfernt", tone: "accent" });
    for (const text of ["Abgelehnt: Der Nutzer will alt nicht entfernen. Nichts geändert.", "Declined: The user does not want to remove alt. Nothing changed."]) {
      expect(forgeToolView("remove_project", { project: "alt" }, done(text))).toMatchObject({ title: "Entfernen abgelehnt", tone: "warning", target: null });
    }
  });
});
