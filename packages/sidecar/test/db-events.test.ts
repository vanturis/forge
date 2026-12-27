import { mkdirSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Db, EVENT_PAGE_LIMIT } from "../src/persistence/db.js";
import { replayText } from "../src/agents/history.js";
import { HISTORY_TYPES } from "../src/persistence/event-types.js";
import { findTask, startedAgents } from "../src/sessions/task-message.js";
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
    { id: "p1", name: "p", path: t.dir, favorite: false, tags: [], technologies: [], profile: "balanced", defaultModel: null, defaultEffort: null, createdAt: now, lastOpenedAt: null, testCommand: null, devCommand: null, parentId: null, gitEnabled: true, agentsEnabled: true, knowledgeEnabled: true, group: null },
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

  it("reads only the tool calls that belong to tasks", () => {
    const use = (toolUseId: string, name: string, input: Record<string, unknown> = {}) => db.appendEvent(sid, { type: "tool.use", toolUseId, name, input, parentToolUseId: null });
    const result = (toolUseId: string, text: string) => db.appendEvent(sid, { type: "tool.result", toolUseId, isError: false, content: { text, truncated: false } });
    use("a1", "Agent", { description: "Suche" });
    result("a1", "done\nagentId: sub1");
    use("r1", "Read");
    result("r1", "text");
    use("b1", "Bash", { command: "pnpm dev" });
    result("b1", "Command running in background with ID: sh1.");
    use("m1", "Bash", { command: "sleep 9" });
    db.appendEvent(sid, { type: "background.task", taskId: "sh2", description: "Warten", state: "started", summary: null, toolUseId: "m1" });
    use("x1", "Bash", { command: "ls" });
    const all = db.listEventsOfTypes(sid, ["tool.use", "tool.result", "background.task"]);
    const few = db.listTaskEvents(sid, [], true);
    expect(few.map((e) => ("toolUseId" in e.body ? e.body.toolUseId : null))).toEqual(["a1", "a1", "b1", "b1", "m1", "m1"]);
    expect(startedAgents(few)).toEqual(new Map([["sub1", "a1"]]));
    for (const q of [{ taskId: "sub1" }, { taskId: "sh1" }, { taskId: "sh2" }, { toolUseId: "b1" }, { toolUseId: "a1" }, { taskId: "none" }]) expect(findTask(few, null, q)).toEqual(findTask(all, null, q));
    // Without searching the texts: the agents are all there, a command only an answer names is not.
    expect(startedAgents(db.listTaskEvents(sid))).toEqual(startedAgents(all));
    expect(findTask(db.listTaskEvents(sid), null, { taskId: "sh1" })).toBeNull();
    expect(db.listTaskEvents(sid, ["x1"]).at(-1)!.body).toMatchObject({ toolUseId: "x1" });
  });

  it("gives the conversation without the tool calls of subagents, and the newest of some types", () => {
    db.appendEvent(sid, { type: "user.message", text: "a", uuid: "u1" });
    db.appendEvent(sid, { type: "tool.use", toolUseId: "t1", name: "Agent", input: {}, parentToolUseId: null });
    db.appendEvent(sid, { type: "tool.use", toolUseId: "t2", name: "Read", input: {}, parentToolUseId: "t1" });
    db.appendEvent(sid, { type: "error", message: "e", retryable: false });
    db.appendEvent(sid, { type: "user.message", text: "b", uuid: "u2" });
    const all = db.listEventsOfTypes(sid, HISTORY_TYPES);
    expect(db.listHistory(sid).map((e) => e.seq)).toEqual([1, 2, 5]);
    expect(replayText(db.listHistory(sid), "u2")).toBe(replayText(all, "u2"));
    expect(db.listNewestOfTypes(sid, ["user.message", "tool.use"], 2).map((e) => e.seq)).toEqual([3, 5]);
  });
});
