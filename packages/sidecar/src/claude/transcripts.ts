import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

/** Claude Code's folder for the transcripts of a working directory: every character but a-z, 0-9 becomes "-". */
const projectDir = (claudeDir: string, cwd: string) => path.join(claudeDir, "projects", cwd.replace(/[^a-zA-Z0-9]/g, "-"));

async function exists(file: string) {
  return stat(file).then(
    (s) => s.isFile(),
    () => false,
  );
}

/** The session's transcript: in the folder of its working directory, else wherever it is. */
export async function mainTranscript(claudeDir: string, sessionId: string, cwd: string): Promise<string | null> {
  const direct = path.join(projectDir(claudeDir, cwd), `${sessionId}.jsonl`);
  if (await exists(direct)) return direct;
  const root = path.join(claudeDir, "projects");
  for (const d of await readdir(root).catch(() => [] as string[])) {
    const f = path.join(root, d, `${sessionId}.jsonl`);
    if (await exists(f)) return f;
  }
  return null;
}

/** agent-<id>.meta.json names the Agent call that started the subagent; it never changes, so each is read once. */
const startedBy = new Map<string, string>();
const READS_AT_ONCE = 32;

/** The subagent transcripts of a session, those of the Agent call `toolUseId` apart from the others. */
export async function subagentTranscripts(main: string, toolUseId: string): Promise<{ own: string[]; others: string[] }> {
  const dir = path.join(main.slice(0, -".jsonl".length), "subagents");
  const names = await readdir(dir).catch(() => [] as string[]);
  const unread = names.filter((n) => n.endsWith(".meta.json")).map((n) => path.join(dir, n)).filter((f) => !startedBy.has(f));
  for (let i = 0; i < unread.length; i += READS_AT_ONCE) {
    await Promise.all(
      unread.slice(i, i + READS_AT_ONCE).map(async (f) => {
        try {
          const meta = JSON.parse(await readFile(f, "utf8")) as { toolUseId?: unknown };
          if (typeof meta.toolUseId === "string") startedBy.set(f, meta.toolUseId);
        } catch {
          // Being written right now, or from a version without it: the transcripts themselves are searched.
        }
      }),
    );
  }
  const own: string[] = [];
  const others: string[] = [];
  for (const n of names) {
    if (!n.endsWith(".jsonl")) continue;
    const file = path.join(dir, n);
    (startedBy.get(file.replace(/\.jsonl$/, ".meta.json")) === toolUseId ? own : others).push(file);
  }
  return { own, others };
}

/** The id Claude Code gave the subagent behind a transcript file. */
export const subagentId = (file: string) => path.basename(file, ".jsonl").replace(/^agent-/, "");
