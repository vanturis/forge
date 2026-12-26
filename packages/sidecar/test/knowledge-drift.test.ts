import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { GitEngine } from "../src/git/git.js";
import { DriftChecker } from "../src/knowledge/drift.js";
import { git, initRepo, tempDir } from "./helpers.js";

let t: ReturnType<typeof tempDir>;
let root: string;
const state = () => path.join(t.dir, "checked.json");

beforeEach(async () => {
  t = tempDir();
  root = path.join(t.dir, "repo");
  mkdirSync(path.join(root, "src"), { recursive: true });
  await initRepo(root);
  await write("const PAUSE_MINUTES = 20;\n");
});
afterEach(() => t.cleanup());

async function write(text: string) {
  writeFileSync(path.join(root, "src", "care.ts"), text);
  await git(root, "add", "-A");
  await git(root, "commit", "-m", "x");
}
const entry = (updatedAt: string) => ({ id: "pause", updatedAt, content: "# Pause\n\n`PAUSE_MINUTES` in `src/care.ts` steht auf 20." });

it("finds an entry whose code changed, shows what touches it, and is quiet once it was compared", async () => {
  await new Promise((r) => setTimeout(r, 1100));
  const e = entry(new Date().toISOString());
  const d = new DriftChecker(new GitEngine(), state());
  expect(await d.moved(root, [e])).toEqual([]);
  await new Promise((r) => setTimeout(r, 1100));
  await write("const PAUSE_MINUTES = 30;\n");
  expect(await d.moved(root, [e])).toEqual([{ id: "pause", files: ["src/care.ts"] }]);
  const found = await d.evidence(root, e, ["src/care.ts"]);
  expect(found!.diff).toContain("+const PAUSE_MINUTES = 30;");
  expect(found!.diff).toContain("-const PAUSE_MINUTES = 20;");
  expect(found!.code).toContain("PAUSE_MINUTES = 30");

  await d.settle(root, e);
  expect(await new DriftChecker(new GitEngine(), state()).moved(root, [e])).toEqual([]);
  // Something else in the same file says nothing about the entry.
  await new Promise((r) => setTimeout(r, 1100));
  await write("const PAUSE_MINUTES = 30;\nconst OTHER = 1;\n");
  expect(await d.moved(root, [e])).toHaveLength(1);
  expect(await d.evidence(root, e, ["src/care.ts"])).toBeNull();
}, 30_000);
