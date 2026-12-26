import { open, stat, type FileHandle } from "node:fs/promises";
import { transcriptImages, transcriptToolImages } from "../claude/attachments.js";
import { mainTranscript, subagentTranscripts } from "../claude/transcripts.js";

type Image = { mediaType: string; base64: string };

/**
 * Where the tool results and messages of one transcript file sit, by tool_use_id and uuid. Transcripts grow beyond 1 GB (every
 * screenshot stays in them as base64) and a chat shows the latest images first, so the file is read from
 * its end backwards, and only as far as the result asked for. `from`..`to` is the part already searched.
 */
interface FileIndex {
  from: number;
  to: number;
  at: Map<string, number>;
  /** searches of one file run one after the other: the later ones find what the first one read */
  queue: Promise<unknown>;
}

const indexes = new Map<string, FileIndex>();
/** files whose index is kept */
const MAX_FILES = 200;
const BLOCK = 4 * 1024 * 1024;
const KEYS = [Buffer.from('"tool_use_id":"'), Buffer.from('"uuid":"')];
/** An id across the border of two blocks is whole in one of them. */
const OVERLAP = 512;
const NEWLINE = 10;
/** step in which the start and end of a line are looked for */
const LINE_STEP = 256 * 1024;

async function read(fh: FileHandle, from: number, to: number): Promise<Buffer> {
  const buf = Buffer.allocUnsafe(Math.max(0, to - from));
  let got = 0;
  while (got < buf.length) {
    const { bytesRead } = await fh.read(buf, got, buf.length - got, from + got);
    if (!bytesRead) break;
    got += bytesRead;
  }
  return buf.subarray(0, got);
}

/** Notes every tool result and message in a part of the file. `newer`: the part comes after what is known, so its entries win. */
async function note(fh: FileHandle, idx: FileIndex, from: number, to: number, newer: boolean) {
  const buf = await read(fh, from, to);
  for (const key of KEYS) {
    for (let i = buf.lastIndexOf(key); i >= 0; i = i ? buf.lastIndexOf(key, i - 1) : -1) {
      const start = i + key.length;
      const end = buf.indexOf(34, start);
      if (end < 0 || end - start > 200) continue;
      const id = buf.toString("latin1", start, end);
      const known = idx.at.get(id);
      if (known === undefined || (newer && known < from + i)) idx.at.set(id, from + i);
    }
  }
}

async function find(fh: FileHandle, idx: FileIndex, id: string): Promise<number | null> {
  const { size } = await fh.stat();
  // A rewritten (shorter) file starts over.
  if (size < idx.to) {
    idx.at.clear();
    idx.from = idx.to = size;
  }
  if (idx.to === 0) idx.from = idx.to = size;
  while (idx.to < size) {
    const to = Math.min(size, idx.to + BLOCK);
    await note(fh, idx, Math.max(0, idx.to - OVERLAP), to, true);
    idx.to = to;
  }
  while (!idx.at.has(id) && idx.from > 0) {
    const from = Math.max(0, idx.from - BLOCK);
    await note(fh, idx, from, Math.min(size, idx.from + OVERLAP), false);
    idx.from = from;
  }
  return idx.at.get(id) ?? null;
}

/** The line around a position; null while its end is not written yet. */
async function lineAt(fh: FileHandle, pos: number): Promise<string | null> {
  const parts: Buffer[] = [];
  for (let to = pos; to > 0; ) {
    const from = Math.max(0, to - LINE_STEP);
    const buf = await read(fh, from, to);
    const nl = buf.lastIndexOf(NEWLINE);
    parts.unshift(buf.subarray(nl + 1));
    if (nl >= 0) break;
    to = from;
  }
  for (let from = pos, step = LINE_STEP; ; from += step, step *= 2) {
    const buf = await read(fh, from, from + step);
    const nl = buf.indexOf(NEWLINE);
    parts.push(nl >= 0 ? buf.subarray(0, nl) : buf);
    if (nl >= 0) return Buffer.concat(parts).toString("utf8");
    if (buf.length < step) return null;
  }
}

/** The images of one tool result or message in one transcript file; null when the file has no such thing (yet). */
async function imagesIn(file: string, id: string, pick = transcriptToolImages): Promise<Image[] | null> {
  const idx: FileIndex = indexes.get(file) ?? { from: 0, to: 0, at: new Map(), queue: Promise.resolve() };
  indexes.delete(file);
  indexes.set(file, idx);
  if (indexes.size > MAX_FILES) indexes.delete(indexes.keys().next().value!);
  const fh = await open(file, "r");
  try {
    const search = idx.queue.then(() => find(fh, idx, id));
    idx.queue = search.catch(() => null);
    const pos = await search;
    if (pos === null) return null;
    const line = await lineAt(fh, pos);
    const images = line && pick([JSON.parse(line)], id);
    // The line moved (file rewritten): the next ask searches again.
    if (line && !images) indexes.delete(file);
    return images || null;
  } catch {
    indexes.delete(file);
    return null;
  } finally {
    await fh.close();
  }
}

/**
 * The images of a tool result, from the session's transcript or, for a call of a subagent, from the
 * transcript of that subagent (<session>/subagents/). `agentToolUseId`: the Agent call that started it.
 */
export async function transcriptImagesOf(claudeDir: string, claudeSessionId: string, cwd: string, toolUseId: string, agentToolUseId: string | null): Promise<Image[] | null> {
  const main = await mainTranscript(claudeDir, claudeSessionId, cwd);
  if (!main) return null;
  if (!agentToolUseId) return imagesIn(main, toolUseId);
  const { own, others } = await subagentTranscripts(main, agentToolUseId);
  for (const f of own) {
    const found = await imagesIn(f, toolUseId);
    if (found) return found;
  }
  // Its transcript is known: a result missing there is only not written yet.
  if (own.length) return null;
  const dated = await Promise.all(others.map(async (f) => ({ f, at: (await stat(f).catch(() => null))?.mtimeMs ?? 0 })));
  for (const { f } of dated.sort((a, b) => b.at - a.at)) {
    const found = await imagesIn(f, toolUseId);
    if (found) return found;
  }
  return imagesIn(main, toolUseId);
}

/** The images of a message the user sent, from the session's transcript. */
export async function messageImagesOf(claudeDir: string, claudeSessionId: string, cwd: string, uuid: string): Promise<Image[] | null> {
  const main = await mainTranscript(claudeDir, claudeSessionId, cwd);
  return main ? imagesIn(main, uuid, transcriptImages) : null;
}
