import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { PolicyRuleId, Settings } from "@forge/protocol";
import { DEFAULT_SETTINGS, Db, MIGRATIONS, AGENTS_ENABLED_VERSION } from "../src/persistence/db.js";
import { tempDir } from "./helpers.js";

let t: ReturnType<typeof tempDir>;
let file: string;

beforeEach(() => {
  t = tempDir();
  mkdirSync(t.dir, { recursive: true });
  file = path.join(t.dir, "forge.db");
});
afterEach(() => t.cleanup());

describe("transparency", () => {
  const migrate = (db: Db) => db.sql.exec(MIGRATIONS.find((m) => m.includes("'transparency'"))!);

  it("starts at medium on a new install", () => {
    const db = new Db(file);
    migrate(db);
    expect(db.getSettings().transparency).toBe("medium");
    db.close();
  });

  it("stays light for installs that never chose, and as chosen for the others", () => {
    const db = new Db(file);
    db.updateSettings({ setupDone: true });
    migrate(db);
    expect(db.getSettings().transparency).toBe("light");
    db.updateSettings({ transparency: "strong" });
    migrate(db);
    expect(db.getSettings().transparency).toBe("strong");
    db.close();
  });
});

describe("model, effort, context and limit hints", () => {
  const migrate = (db: Db) => db.sql.exec(MIGRATIONS.find((m) => m.includes("'fullContextWindow'"))!);
  const chosen = { defaultModel: "opus", defaultEffort: "high", subagentEffort: "high", fullContextWindow: true, limitWarnings: false, longSessionTokens: 800_000 };

  it("starts a new install with the owner's choices", () => {
    const db = new Db(file);
    migrate(db);
    expect(db.getSettings()).toMatchObject({ ...chosen, focusChat: false, transparency: "medium" });
    db.close();
  });

  it("changes nothing for installs that were set up before", () => {
    const db = new Db(file);
    db.updateSettings({ setupDone: true, defaultModel: "sonnet" });
    migrate(db);
    expect(db.getSettings()).toMatchObject({ defaultModel: "sonnet", defaultEffort: null, subagentEffort: null, fullContextWindow: false, limitWarnings: true, longSessionTokens: 600_000 });
    db.close();
  });
});

describe("blocklist", () => {
  it("has every rule on for a new install", () => {
    const db = new Db(file);
    expect(db.getSettings().disabledPolicyRules).toEqual([]);
    db.close();
  });

  it("drops the rules of older versions and keeps the choice for the others", () => {
    const db = new Db(file);
    db.updateSettings({ disabledPolicyRules: ["git-push-protected", "git-reset-hard", "write-outside-project"] as PolicyRuleId[] });
    expect(db.getSettings().disabledPolicyRules).toEqual(["git-reset-hard"]);
    db.close();
  });
});

describe("phone and prompt templates of older versions", () => {
  it("go with their tables and settings; what they used counts as other", () => {
    const at = MIGRATIONS.findIndex((m) => m.includes("DROP TABLE IF EXISTS phone_calls"));
    const old = new DatabaseSync(file);
    old.enableDefensive(false);
    for (const m of MIGRATIONS.slice(0, at)) old.exec(m);
    old.exec(`PRAGMA user_version = ${at}`);
    old.exec("INSERT INTO settings(key, value) VALUES('phone', '{}'), ('templateLearning', '{}'), ('learnTemplates', 'true'), ('sounds', 'false')");
    old.exec("INSERT INTO claude_usage(ts, kind, purpose, duration_ms) VALUES('2026-12-01T10:00:00.000Z', 'phone', 'phone', 1), ('2026-12-01T10:00:00.000Z', 'assist', 'templates', 1), ('2026-12-01T10:00:00.000Z', 'assist', 'commit', 1)");
    old.close();
    const db = new Db(file);
    expect(Object.keys(db.rawSettings())).toEqual(expect.not.arrayContaining(["phone", "templateLearning", "learnTemplates"]));
    expect(db.getSettings().sounds).toBe(false);
    expect(db.sql.prepare("SELECT kind, purpose FROM claude_usage ORDER BY id").all().map((r) => ({ ...r }))).toEqual([
      { kind: "assist", purpose: "other" },
      { kind: "assist", purpose: "other" },
      { kind: "assist", purpose: "commit" },
    ]);
    expect(db.sql.prepare("SELECT name FROM sqlite_master WHERE name IN ('phone_calls', 'prompt_templates')").all()).toEqual([]);
    db.close();
  });
});

describe("language", () => {
  const migration = MIGRATIONS.find((m) => m.includes("SELECT 'language'"))!;
  let saved: Settings["language"];
  // setup-language.ts makes German the default for the other tests; here the real default counts.
  beforeEach(() => {
    saved = DEFAULT_SETTINGS.language;
    DEFAULT_SETTINGS.language = "en";
  });
  afterEach(() => {
    DEFAULT_SETTINGS.language = saved;
  });

  /** Runs the language migration again as on an update, after taking out what the first run stored. */
  function rerunMigration(db: Db) {
    db.sql.exec("DELETE FROM settings WHERE key = 'language'");
    db.sql.exec(migration);
  }

  it("is English on a new install", () => {
    expect(migration).toContain("'language'");
    const db = new Db(file);
    expect(db.getSettings().language).toBe("en");
    rerunMigration(db);
    expect(db.getSettings().language).toBe("en");
    db.close();
  });

  it("stays German for installs that already had settings", () => {
    const db = new Db(file);
    db.updateSettings({ defaultProfile: "balanced" });
    rerunMigration(db);
    expect(db.getSettings().language).toBe("de");
    db.close();
  });

  it("stays German for installs that already had projects", () => {
    const db = new Db(file);
    db.insertProject(
      { id: "p1", name: "p", path: t.dir, favorite: false, tags: [], technologies: [], profile: "balanced", defaultModel: null, defaultEffort: null, createdAt: new Date().toISOString(), lastOpenedAt: null, testCommand: null, devCommand: null, parentId: null, gitEnabled: true, agentsEnabled: true, knowledgeEnabled: true, group: null },
      t.dir.toLowerCase(),
    );
    rerunMigration(db);
    expect(db.getSettings().language).toBe("de");
    db.close();
  });

  it("keeps a language that was already chosen", () => {
    const db = new Db(file);
    db.updateSettings({ language: "en" });
    db.sql.exec(migration);
    expect(db.getSettings().language).toBe("en");
    db.close();
  });
});

// Every migration on a real file, twice per test: the Windows runner needs over 5 s for that.
describe("agents_enabled migration order", { timeout: 30_000 }, () => {
  /** An install whose schema has every migration up to agents_enabled but that one, stored as `userVersion`. */
  function withoutAgentsEnabled(userVersion: number) {
    const sql = new DatabaseSync(file);
    for (const m of MIGRATIONS.slice(0, AGENTS_ENABLED_VERSION).filter((m) => !m.includes("agents_enabled"))) sql.exec(m);
    sql.exec(`PRAGMA user_version = ${userVersion}`);
    sql.close();
  }

  function agentsEnabledColumns(db: Db) {
    return (db.sql.prepare("PRAGMA table_info(projects)").all() as { name: string }[]).filter((c) => c.name === "agents_enabled");
  }

  it("adds the column for installs from 0.1.111 to 0.1.117", () => {
    withoutAgentsEnabled(AGENTS_ENABLED_VERSION - 1);
    const db = new Db(file);
    expect(agentsEnabledColumns(db)).toHaveLength(1);
    db.close();
  });

  it("adds the column for installs that 0.1.118 migrated without it", () => {
    withoutAgentsEnabled(AGENTS_ENABLED_VERSION);
    const db = new Db(file);
    expect(agentsEnabledColumns(db)).toHaveLength(1);
    db.close();
  });

  it("leaves complete installs alone", () => {
    new Db(file).close();
    const db = new Db(file);
    expect(agentsEnabledColumns(db)).toHaveLength(1);
    expect((db.sql.prepare("PRAGMA user_version").get() as { user_version: number }).user_version).toBe(MIGRATIONS.length);
    db.close();
  });
});
