import { mkdirSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Db, EVENT_PAGE_LIMIT } from "../src/persistence/db.js";
import { tempDir } from "./helpers.js";

let t: ReturnType<typeof tempDir>;
let db: Db;
const sid = "s1";

beforeEach(() => {
  t = tempDir();
  mkdirSync(t.dir, { recursive: true });
  db = new Db(path.join(t.dir, "forge.db"));
  const now = new Date().toISOString();
  db.insertProject(
    { id: "p1", name: "p", path: t.dir, favorite: false, tags: [], technologies: [], profile: "balanced", defaultModel: null, defaultEffort: null, createdAt: now, lastOpenedAt: null, testCommand: null, devCommand: null, parentId: null, gitEnabled: true, agentsEnabled: true, group: null },
    t.dir.toLowerCase(),
  );
  db.insertSession({ id: sid, projectId: "p1", claudeSessionId: null, cwd: t.dir, title: null, model: null, effort: null, profile: "balanced", permissionMode: "default", status: "idle", apiKeySource: null, createdAt: now, updatedAt: now, lastError: null });
});
afterEach(() => {
  db.close();
  t.cleanup();
});

describe("listEvents", () => {
  it("returns the newest events of a long session in ascending order and pages older ones", () => {
    const total = EVENT_PAGE_LIMIT + 5;
    db.sql.exec("BEGIN");
    for (let i = 1; i <= total; i++) {
      db.appendEvent(sid, i % 1000 === 0 ? { type: "user.message", text: `m${i}`, uuid: `u${i}` } : { type: "error", message: `e${i}`, retryable: false });
    }
    db.sql.exec("COMMIT");
    const page = db.listEvents(sid);
    expect(page).toHaveLength(EVENT_PAGE_LIMIT);
    expect(page[0]!.seq).toBe(6);
    expect(page.at(-1)!.seq).toBe(total);
    expect(db.listEvents(sid, 0, { beforeSeq: 6 }).map((e) => e.seq)).toEqual([1, 2, 3, 4, 5]);
    expect(db.listEvents(sid, EVENT_PAGE_LIMIT).map((e) => e.seq)).toEqual([20_001, 20_002, 20_003, 20_004, 20_005]);
    // the echo filter needs every user message id, not just the newest page
    expect(db.listUserMessageUuids(sid)).toHaveLength(20);
  });
});

describe("indexEventTypes", () => {
  it("leads to the prompts of a long session, which are the same without it", () => {
    for (let i = 1; i <= 30; i++) db.appendEvent(sid, i % 10 === 0 ? { type: "user.message", text: `m${i}`, uuid: `u${i}` } : { type: "error", message: `e${i}`, retryable: false });
    const found = () => db.listEventsOfTypes(sid, ["user.message", "approval.request"], 10).map((e) => e.seq);
    const activity = () => db.sessionActivity("2000", "3000", null, 10).map(({ session: _s, ...a }) => a);
    const before = [found(), activity()];
    expect(before[0]).toEqual([20, 30]);
    // Too large a file goes without.
    expect(db.indexEventTypes(1)).toBe(false);
    expect(db.indexEventTypes()).toBe(true);
    expect(db.indexEventTypes()).toBe(false);
    expect([found(), activity()]).toEqual(before);
    const plan = db.sql.prepare("EXPLAIN QUERY PLAN SELECT seq, ts, body FROM events WHERE session_id = ? AND +seq > ? AND type IN (?, ?) ORDER BY +seq ASC").all(sid, 0, "a", "b") as { detail: string }[];
    expect(plan[0]!.detail).toContain("events_type (session_id=? AND type=?)");
  });
});
