import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SessionEventBody } from "@forge/protocol";
import { Db, MIGRATIONS } from "../src/persistence/db.js";
import { tempDir } from "./helpers.js";

let t: ReturnType<typeof tempDir>;
let file: string;

const CONVERSION = MIGRATIONS.findIndex((m) => m.includes("CREATE VIEW events_fts_source"));

const events: SessionEventBody[] = [
  { type: "user.message", text: "Bitte den Kompressor prüfen" },
  { type: "assistant.text", messageId: "m1", index: 0, text: "Der Kompressor läuft, die Leitung tropft" },
  { type: "tool.use", toolUseId: "t1", name: "Bash", input: { command: "grep -rn Ventilator src", description: "Ventilator suchen" }, parentToolUseId: null },
  { type: "tool.result", toolUseId: "t1", isError: false, content: { text: "src/luefter.ts: Ventilator dreht", truncated: false } },
  { type: "error", message: "Kompressor ohne Index", retryable: false },
];

function seed(db: Db, sessionId: string) {
  const now = new Date().toISOString();
  db.insertSession({ id: sessionId, projectId: "p1", claudeSessionId: null, cwd: t.dir, title: null, model: null, effort: null, profile: "balanced", permissionMode: "default", status: "idle", apiKeySource: null, createdAt: now, updatedAt: now, lastError: null });
  for (const e of events) db.appendEvent(sessionId, e);
}

function project(db: Db) {
  const now = new Date().toISOString();
  db.insertProject(
    { id: "p1", name: "p", path: t.dir, favorite: false, tags: [], technologies: [], profile: "balanced", defaultModel: null, defaultEffort: null, createdAt: now, lastOpenedAt: null, testCommand: null, devCommand: null, parentId: null, gitEnabled: true, agentsEnabled: true, knowledgeEnabled: true, group: null },
    t.dir.toLowerCase(),
  );
}

/** A database as an install before the conversion left it: the index with its own copy of the text. */
function oldDatabase(withSessions: (db: Db) => void) {
  const raw = new DatabaseSync(file);
  raw.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  for (let v = 0; v < CONVERSION; v++) raw.exec(MIGRATIONS[v]!);
  raw.exec(`PRAGMA user_version = ${CONVERSION}`);
  // Db writes with today's columns; those added later go again below, so the migration can add them.
  raw.exec("ALTER TABLE sessions ADD COLUMN agent TEXT NOT NULL DEFAULT 'claude'; ALTER TABLE projects ADD COLUMN provider_models TEXT NOT NULL DEFAULT '{}'; ALTER TABLE projects ADD COLUMN knowledge_enabled INTEGER NOT NULL DEFAULT 1");
  raw.close();
  // Db only migrates forward, so writing through it before the conversion needs the old version count.
  const before = MIGRATIONS.splice(CONVERSION);
  try {
    const db = new Db(file);
    withSessions(db);
    db.sql.exec("ALTER TABLE sessions DROP COLUMN agent; ALTER TABLE projects DROP COLUMN provider_models; ALTER TABLE projects DROP COLUMN knowledge_enabled");
    db.close();
  } finally {
    MIGRATIONS.push(...before);
  }
}

/** Entries in the index itself, without the join to events that hides what a broken delete left behind. */
const indexed = (db: Db, term: string) => (db.sql.prepare("SELECT count(*) AS n FROM events_fts WHERE events_fts MATCH ?").get(term) as { n: number }).n;
const integrity = (db: Db) => db.sql.exec("INSERT INTO events_fts(events_fts) VALUES ('integrity-check')");
const contentTable = (db: Db) => db.sql.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'events_fts_content'").get();
const hits = (db: Db, q: string) => db.searchEvents(q, 20).map((h) => `${h.sessionId}:${h.role}:${h.snippet.replace(/[^\p{L}\p{N} :./-]/gu, "")}`);

beforeEach(() => {
  t = tempDir();
  mkdirSync(t.dir, { recursive: true });
  file = path.join(t.dir, "forge.db");
});
afterEach(() => t.cleanup());

describe("search index without its own text copy", () => {
  it("keeps the old index: same hits and snippets after the conversion, without a rebuild", () => {
    let before: string[][] = [];
    oldDatabase((db) => {
      project(db);
      seed(db, "s1");
      seed(db, "s2");
      before = ["Kompressor", "Ventilator", "tropft"].map((q) => hits(db, q));
    });
    expect(before[0]).toHaveLength(4);

    const db = new Db(file);
    expect(db.sql.prepare("SELECT sql FROM sqlite_schema WHERE name = 'events_fts'").get()).toMatchObject({ sql: expect.stringContaining("events_fts_source") });
    expect(["Kompressor", "Ventilator", "tropft"].map((q) => hits(db, q))).toEqual(before);
    expect(() => integrity(db)).not.toThrow();
    db.close();
  });

  it("indexes new events and forgets deleted sessions without breaking the index", () => {
    oldDatabase((db) => {
      project(db);
      seed(db, "s1");
    });
    const db = new Db(file);
    seed(db, "s2");
    expect(hits(db, "Ventilator").filter((h) => h.startsWith("s2:"))).toHaveLength(2);

    expect(indexed(db, "Kompressor")).toBe(4);
    db.deleteSession("s1");
    expect(hits(db, "Kompressor").map((h) => h.split(":")[0])).toEqual(["s2", "s2"]);
    expect(indexed(db, "Kompressor")).toBe(2);
    expect(() => integrity(db)).not.toThrow();
    db.close();
  });

  it("deletes the old text copy step by step, then the table, and search keeps working", () => {
    oldDatabase((db) => {
      project(db);
      seed(db, "s1");
      seed(db, "s2");
    });
    const db = new Db(file);
    expect(contentTable(db)).toBeTruthy();
    let steps = 0;
    while (db.dropOldSearchCopy(3)) steps++;
    expect(steps).toBeGreaterThan(1);
    expect(contentTable(db)).toBeUndefined();
    expect(db.dropOldSearchCopy()).toBe(false);
    expect(hits(db, "tropft")).toHaveLength(2);
    expect(() => integrity(db)).not.toThrow();
    // defensive mode is back on: the schema cannot be written by accident
    db.sql.exec("PRAGMA writable_schema = ON");
    expect(db.sql.prepare("PRAGMA writable_schema").get()).toEqual({ writable_schema: 0 });
    db.close();
  });

  it("works the same on a fresh install", () => {
    const db = new Db(file);
    project(db);
    seed(db, "s1");
    expect(hits(db, "Kompressor")).toHaveLength(2);
    while (db.dropOldSearchCopy());
    expect(contentTable(db)).toBeUndefined();
    db.deleteSession("s1");
    expect(hits(db, "Kompressor")).toEqual([]);
    expect(indexed(db, "Kompressor") + indexed(db, "Ventilator")).toBe(0);
    expect(() => integrity(db)).not.toThrow();
    db.close();
  });

  it("compacts only when much of the file is free and the file is small enough", () => {
    const db = new Db(file);
    project(db);
    seed(db, "s1");
    expect(db.compactIfWorthIt()).toBe(0);
    db.close();
  });
});
