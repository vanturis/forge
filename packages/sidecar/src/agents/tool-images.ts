import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const KEEP_MS = 30 * 24 * 60 * 60_000;
const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

export interface ToolImage {
  data: string;
  mimeType: string;
}

/**
 * Images of the messages the user sent, and those in tool results of sessions Claude Code does not lead: its
 * transcript keeps them for the others.
 * One folder per session, one file per image, 30 days.
 */
export class ToolImageStore {
  constructor(private readonly dir: string) {}

  /** ids come from another program, so they only name a file as a hash */
  private folder(sessionId: string, toolUseId: string) {
    return path.join(this.dir, createHash("sha256").update(sessionId).digest("hex").slice(0, 32), createHash("sha256").update(toolUseId).digest("hex").slice(0, 32));
  }

  async keep(sessionId: string, toolUseId: string, images: ToolImage[]): Promise<number> {
    const known = images.filter((i) => TYPES[i.mimeType]);
    if (!known.length) return 0;
    const dir = this.folder(sessionId, toolUseId);
    await mkdir(dir, { recursive: true });
    await Promise.all(known.map((i, n) => writeFile(path.join(dir, `${n}.${TYPES[i.mimeType]}`), Buffer.from(i.data, "base64"))));
    return known.length;
  }

  async read(sessionId: string, toolUseId: string): Promise<Array<{ mediaType: string; base64: string }> | null> {
    const dir = this.folder(sessionId, toolUseId);
    const files = (await readdir(dir).catch(() => [])).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
    if (!files.length) return null;
    return Promise.all(
      files.map(async (f) => ({ mediaType: Object.keys(TYPES).find((t) => f.endsWith(`.${TYPES[t]}`)) ?? "image/png", base64: (await readFile(path.join(dir, f))).toString("base64") })),
    );
  }

  async forget(sessionId: string) {
    await rm(path.dirname(this.folder(sessionId, "")), { recursive: true, force: true }).catch(() => {});
  }

  async prune(now = Date.now()) {
    for (const s of await readdir(this.dir).catch(() => [])) {
      const session = path.join(this.dir, s);
      const calls = await readdir(session).catch(() => []);
      let left = calls.length;
      for (const c of calls) {
        const dir = path.join(session, c);
        const at = (await stat(dir).catch(() => null))?.mtimeMs;
        if (at === undefined || now - at < KEEP_MS) continue;
        await rm(dir, { recursive: true, force: true }).catch(() => {});
        left--;
      }
      if (!left) await rm(session, { recursive: true, force: true }).catch(() => {});
    }
  }
}
