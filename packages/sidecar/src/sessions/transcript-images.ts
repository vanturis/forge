import { createReadStream } from "node:fs";
import { open, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { transcriptToolImages } from "../claude/attachments.js";

type Image = { mediaType: string; base64: string };

/**
 * Where the image results of one transcript file sit: the byte range of each line that holds a tool
 * result with an image, by tool_use_id. Transcripts grow to hundreds of MB (every screenshot stays in
 * them as base64); reading one through the SDK for every image card took minutes. The file is scanned
 * once, then only from where the last scan stopped, and an image is read from its own line.
 */
interface FileIndex {
  scanned: number;
  lines: Map<string, [start: number, end: number]>;
  scanning: Promise<void> | null;
}

const indexes = new Map<string, FileIndex>();
const IMAGE = Buffer.from('"type":"image"');
const RESULT = Buffer.from('"tool_result"');
const ID_RE = /"tool_use_id":"([^"]+)"/g;

/** Claude Code's folder for the transcripts of a working directory: every character but a-z, 0-9 becomes "-". */
const projectDir = (claudeDir: string, cwd: string) => path.join(claudeDir, "projects", cwd.replace(/[^a-zA-Z0-9]/g, "-"));

async function exists(file: string) {
  return stat(file).then(
    (s) => s.isFile(),
    () => false,
  );
}

/** The session's transcript: in the folder of its working directory, else wherever it is. */
async function mainTranscript(claudeDir: string, sessionId: string, cwd: string): Promise<string | null> {
  const direct = path.join(projectDir(claudeDir, cwd), `${sessionId}.jsonl`);
  if (await exists(direct)) return direct;
  const root = path.join(claudeDir, "projects");
  for (const d of await readdir(root).catch(() => [] as string[])) {
    const f = path.join(root, d, `${sessionId}.jsonl`);
    if (await exists(f)) return f;
  }
  return null;
}

/** Scans what was added to the file since the last scan; only whole lines count, a line still being written waits. */
async function scan(file: string, idx: FileIndex): Promise<void> {
  const { size } = await stat(file);
  // A rewritten (shorter) file starts over.
  if (size < idx.scanned) {
    idx.scanned = 0;
    idx.lines.clear();
  }
  if (size === idx.scanned) return;
  const from = idx.scanned;
  let lineStart = from;
  await new Promise<void>((resolve, reject) => {
    const s = createReadStream(file, { start: from, end: size - 1 });
    let pending: Buffer[] = [];
    let pos = from;
    s.on("data", (data: Buffer | string) => {
      const chunk = typeof data === "string" ? Buffer.from(data) : data;
      let at = 0;
      for (;;) {
        const nl = chunk.indexOf(10, at);
        if (nl < 0) {
          if (at < chunk.length) pending.push(chunk.subarray(at));
          break;
        }
        const part = chunk.subarray(at, nl);
        const line = pending.length ? Buffer.concat([...pending, part]) : part;
        pending = [];
        if (line.includes(IMAGE) && line.includes(RESULT)) {
          for (const m of line.toString("utf8").matchAll(ID_RE)) idx.lines.set(m[1]!, [lineStart, lineStart + line.length]);
        }
        lineStart = pos + nl + 1;
        at = nl + 1;
      }
      pos += chunk.length;
    });
    s.on("end", () => resolve());
    s.on("error", reject);
  });
  idx.scanned = lineStart;
}

/** The images of one tool result in one transcript file; null when the file has no such result (yet). */
async function imagesIn(file: string, toolUseId: string): Promise<Image[] | null> {
  let idx = indexes.get(file);
  if (!idx) {
    idx = { scanned: 0, lines: new Map(), scanning: null };
    indexes.set(file, idx);
  }
  if (!idx.lines.has(toolUseId)) {
    // Several cards ask at once: one scan serves them all.
    const current = idx;
    current.scanning ??= scan(file, current).finally(() => (current.scanning = null));
    await current.scanning;
  }
  const range = idx.lines.get(toolUseId);
  if (!range) return null;
  const fh = await open(file, "r");
  try {
    const buf = Buffer.alloc(range[1] - range[0]);
    await fh.read(buf, 0, buf.length, range[0]);
    return transcriptToolImages([JSON.parse(buf.toString("utf8"))], toolUseId);
  } catch {
    // The line moved (file rewritten): the next ask scans again.
    indexes.delete(file);
    return null;
  } finally {
    await fh.close();
  }
}

/**
 * The images of a tool result, from the session's transcript or the transcripts of its subagents
 * (a subagent's calls are only in its own file under <session>/subagents/).
 */
export async function transcriptImagesOf(claudeDir: string, claudeSessionId: string, cwd: string, toolUseId: string, inSubagent: boolean): Promise<Image[] | null> {
  const main = await mainTranscript(claudeDir, claudeSessionId, cwd);
  if (!main) return null;
  if (!inSubagent) {
    const found = await imagesIn(main, toolUseId);
    if (found) return found;
  }
  const subDir = path.join(path.dirname(main), claudeSessionId, "subagents");
  const files = (await readdir(subDir).catch(() => [] as string[])).filter((f) => f.endsWith(".jsonl"));
  for (const f of files) {
    const found = await imagesIn(path.join(subDir, f), toolUseId);
    if (found) return found;
  }
  return inSubagent ? imagesIn(main, toolUseId) : null;
}
