import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { run } from "../src/util/proc.js";

export function tempDir(prefix = "forge-test-"): { dir: string; cleanup: () => void } {
  // Spaces and umlauts on purpose: paths like these must work everywhere.
  // Resolved, as FORGE stores paths: the temp folder is a link on macOS and a short name on Windows runners.
  const base = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), prefix)));
  const dir = path.join(base, "Projekte mit Ümläut");
  return {
    dir,
    // On Windows a program that just ended may still hold a folder for a moment.
    cleanup: () => rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }),
  };
}

export async function git(cwd: string, ...args: string[]) {
  const r = await run("git", args, { cwd });
  if (r.code !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

export async function initRepo(cwd: string) {
  await git(cwd, "init", "-b", "main");
  await git(cwd, "config", "user.email", "test@forge.local");
  await git(cwd, "config", "user.name", "FORGE Test");
  await git(cwd, "config", "commit.gpgsign", "false");
}
