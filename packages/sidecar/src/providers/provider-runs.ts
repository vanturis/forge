import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { StringDecoder } from "node:string_decoder";
import { AGENT_NAMES, ForgeError, providerOf, type AgentId, type FileDiff, type GeneratedImage, type ProviderFile, type ProviderId, type ProviderRun, type ProviderRunKind } from "@forge/protocol";
import { imageSize } from "../claude/attachments.js";
import { stripAnsi } from "../claude/setup.js";
import { meterKey, tokenMeters } from "../claude/token-meter.js";
import type { GitEngine } from "../git/git.js";
import { GROUP_SPAWN, killTree, onFinished } from "../util/proc.js";
import { tr } from "../i18n/index.js";
import type { ProviderService } from "./provider-service.js";
import type { ProviderEvent, RunUsage } from "./types.js";

const LIMIT_MS: Record<ProviderRunKind, number> = { ask: 20 * 60_000, task: 45 * 60_000, image: 10 * 60_000 };
/** Nothing from the tool for this long: the vendor's service hangs (seen with Antigravity). A task may run a slow command. */
const SILENCE_MS: Record<ProviderRunKind, number> = { ask: 4 * 60_000, task: 15 * 60_000, image: 4 * 60_000 };
/** Jobs that may change files in one folder at the same time; Claude splits the files between them. */
const MAX_WRITERS = 4;
const MAX_STEPS = 80;
const MAX_DETAIL = 300;
const MAX_SAID = 2000;
const MAX_ANSWER = 60_000;
const MAX_LINE = 8 * 1024 * 1024;
const STDERR_TAIL = 4000;
/** Steps come in bursts; windows need no more than this many updates. */
const EMIT_EVERY_MS = 250;
const KEEP_MS = 30 * 24 * 60 * 60_000;
const MAX_KEPT = 300;
const MEDIA: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

export interface RunRequest {
  provider: AgentId;
  kind: ProviderRunKind;
  prompt: string;
  /** what the run shows as its prompt, when FORGE added instructions */
  shownPrompt?: string;
  /** where it works; an image is made in a folder of its own */
  cwd?: string;
  sessionId?: string | null;
  toolUseId?: string | null;
  projectId?: string | null;
  model?: string | null;
  threadId?: string | null;
  /** image files to build on; copied into the run's folder */
  references?: string[];
  signal?: AbortSignal;
}

type Helper = Awaited<ReturnType<ProviderService["helper"]>>;

export interface ProviderRunsDeps {
  dir: string;
  service: ProviderService;
  git: Pick<GitEngine, "worktreeTree" | "treeStats" | "treeDiff">;
  emit(run: ProviderRun): void;
  /** counts the tokens of a finished run */
  record?(run: ProviderRun, usage: RunUsage): void;
  silenceMs?: number;
  now?: () => number;
}

interface Active {
  run: ProviderRun;
  child: ChildProcess | null;
  stopped: boolean;
  done: Promise<ProviderRun>;
}

/** A job that changes files. Jobs in one folder at the same time know each other, so each is only shown its own changes. */
interface Writer {
  /** files it reported as changed: comparable path to the path as written */
  touched: Map<string, string>;
  peers: Set<Writer>;
}

const samePath = (p: string) => (process.platform === "win32" ? path.resolve(p).toLowerCase() : path.resolve(p));

/**
 * Jobs of other providers: starts their tool, follows its output and keeps what came out in the data
 * folder (one folder per run with run.json and its images), so a chat card still shows it after a restart.
 */
export class ProviderRuns {
  private readonly active = new Map<string, Active>();
  /** writing jobs by folder */
  private readonly writing = new Map<string, Set<Writer>>();

  constructor(private readonly d: ProviderRunsDeps) {}

  private now() {
    return (this.d.now ?? Date.now)();
  }

  private folder(id: string) {
    return path.join(this.d.dir, id);
  }

  /** Starts a job and returns once the tool runs; `done` resolves with the finished run, also a failed one. */
  async start(req: RunRequest): Promise<{ run: ProviderRun; done: Promise<ProviderRun> }> {
    const helper = await this.d.service.helper(req.provider, req.model ?? null);
    if (req.signal?.aborted) throw new ForgeError("CONFLICT", tr().core.providers.stopped);
    const { writer, leave } = this.enter(req);
    const now = this.now();
    const run: ProviderRun = {
      id: `${now.toString(36)}-${randomBytes(4).toString("hex")}`,
      provider: req.provider,
      kind: req.kind,
      sessionId: req.sessionId ?? null,
      toolUseId: req.toolUseId ?? null,
      projectId: req.projectId ?? null,
      prompt: (req.shownPrompt ?? req.prompt).slice(0, 8000),
      model: helper.model,
      status: "running",
      steps: [],
      stepCount: 0,
      answer: "",
      error: null,
      files: [],
      denied: [],
      images: [],
      snapshot: null,
      threadId: req.threadId ?? null,
      startedAt: new Date(now).toISOString(),
      endedAt: null,
    };
    const active: Active = { run, child: null, stopped: false, done: Promise.resolve(run) };
    this.active.set(run.id, active);
    try {
      const dir = this.folder(run.id);
      await mkdir(dir, { recursive: true });
      const references = await this.copyReferences(dir, req.references ?? []);
      const cwd = req.kind === "image" ? dir : req.cwd!;
      // No git, or a repository it cannot read: the files the tool reports have to do.
      const before = req.kind === "task" ? await this.d.git.worktreeTree(cwd).catch(() => null) : null;
      await this.write(run);
      active.done = this.execute(active, helper, req, cwd, references, before, writer).finally(() => {
        this.active.delete(run.id);
        leave();
      });
    } catch (e) {
      this.active.delete(run.id);
      leave();
      await rm(this.folder(run.id), { recursive: true, force: true }).catch(() => null);
      throw e;
    }
    this.d.emit({ ...run });
    return { run: { ...run }, done: active.done };
  }

  private enter(req: RunRequest): { writer: Writer; leave: () => void } {
    const writer: Writer = { touched: new Map(), peers: new Set() };
    if (req.kind !== "task" || !req.cwd) return { writer, leave: () => {} };
    const folder = samePath(req.cwd);
    const others = this.writing.get(folder) ?? new Set<Writer>();
    if (others.size >= MAX_WRITERS) throw new ForgeError("CONFLICT", tr().core.providers.tooManyWriting(MAX_WRITERS));
    for (const o of others) {
      o.peers.add(writer);
      writer.peers.add(o);
    }
    this.writing.set(folder, others.add(writer));
    return {
      writer,
      leave: () => {
        others.delete(writer);
        if (!others.size && this.writing.get(folder) === others) this.writing.delete(folder);
      },
    };
  }

  private async copyReferences(dir: string, files: string[]): Promise<string[]> {
    const names: string[] = [];
    for (const [i, file] of files.entries()) {
      const ext = path.extname(file).toLowerCase();
      if (!MEDIA[ext]) throw new ForgeError("VALIDATION", tr().core.providers.notAnImage(path.basename(file)));
      const name = `reference-${i + 1}${ext}`;
      await copyFile(file, path.join(dir, name)).catch(() => {
        throw new ForgeError("PATH_INVALID", tr().core.providers.imageUnreadable(path.basename(file)));
      });
      names.push(name);
    }
    return names;
  }

  private async execute(a: Active, { program, adapter, env, effort, subagentEffort }: Helper, req: RunRequest, cwd: string, references: string[], before: string | null, writer: Writer): Promise<ProviderRun> {
    const { run } = a;
    const logFile = path.join(this.folder(run.id), "tool.log");
    const { args, input } = adapter.run(
      { prompt: req.prompt, write: req.kind === "task", image: req.kind === "image", model: run.model, effort, subagentEffort, threadId: run.threadId, references },
      { platform: this.d.service.platform, home: this.d.service.home, cwd, env, logFile },
    );
    const m = tr().core.providers;
    let stderr = "";
    let ended: { ok: boolean; usage?: RunUsage } | null = null;
    let timedOut = false;
    let silent = false;
    const silenceMs = this.d.silenceMs ?? SILENCE_MS[req.kind];
    let lastEmit = 0;
    let pending: ReturnType<typeof setTimeout> | null = null;
    const publish = () => {
      if (pending) return;
      const wait = Math.max(0, lastEmit + EMIT_EVERY_MS - Date.now());
      pending = setTimeout(() => {
        pending = null;
        lastEmit = Date.now();
        if (run.status === "running") this.d.emit({ ...run, steps: [...run.steps] });
      }, wait);
    };
    const stepIds: string[] = [];
    const meter = tokenMeters[run.provider];
    const meterId = meterKey("run");
    const heardOf = new Map<string, number>();
    const said = (id: string, chars: number) => {
      meter.wrote(meterId, Math.max(0, chars - (heardOf.get(id) ?? 0)));
      heardOf.set(id, chars);
    };
    const apply = (e: ProviderEvent) => {
      switch (e.type) {
        case "thread":
          run.threadId = e.id;
          void this.ownThreads().then((ids) => ids.add(e.id));
          break;
        case "text":
          run.answer = e.text.slice(0, MAX_ANSWER);
          said("answer", e.text.length);
          break;
        case "step": {
          const step = { kind: e.kind, detail: e.kind === "say" ? e.detail.slice(0, MAX_SAID) : this.shorten(e.detail, cwd, e.kind === "edit"), failed: e.failed === true };
          const at = stepIds.indexOf(e.id);
          if (e.kind === "say" || at < 0) said(e.id, e.detail.length);
          else meter.resume(meterId);
          if (at >= 0) run.steps[at] = step;
          else {
            stepIds.push(e.id);
            run.steps.push(step);
            run.stepCount++;
            if (run.steps.length > MAX_STEPS) {
              run.steps.shift();
              stepIds.shift();
            }
          }
          break;
        }
        case "file":
          writer.touched.set(samePath(path.resolve(cwd, e.path)), path.resolve(cwd, e.path));
          break;
        case "denied":
          if (run.denied.length < 20 && !run.denied.includes(e.what)) run.denied.push(this.shorten(e.what, cwd));
          break;
        case "error":
          if (e.message) run.error = e.message.slice(0, 2000);
          break;
        case "end":
          ended = { ok: e.ok, usage: e.usage };
          meter.finish(meterId, e.usage?.outputTokens ?? null);
          if (e.answer) run.answer = e.answer.slice(0, MAX_ANSWER);
          // The last thing it said is the answer, which the card shows on its own.
          if (run.steps.at(-1)?.kind === "say" && run.answer.startsWith(run.steps.at(-1)!.detail)) {
            run.steps.pop();
            stepIds.pop();
            run.stepCount--;
          }
          break;
      }
    };

    const startedAt = this.now();
    meter.resume(meterId);
    const code = await new Promise<number | null>((resolve) => {
      const child = spawn(program, args, { cwd, env, shell: false, windowsHide: true, stdio: ["pipe", "pipe", "pipe"], ...GROUP_SPAWN });
      a.child = child;
      const stop = () => {
        a.stopped = true;
        killTree(child);
      };
      const timer = setTimeout(() => {
        timedOut = true;
        killTree(child);
      }, LIMIT_MS[req.kind]);
      let heard = Date.now();
      const watch = setInterval(() => {
        if (Date.now() - heard < silenceMs) return;
        silent = true;
        killTree(child);
      }, Math.min(10_000, silenceMs));
      req.signal?.addEventListener("abort", stop, { once: true });
      const finish = (c: number | null) => {
        clearTimeout(timer);
        clearInterval(watch);
        req.signal?.removeEventListener("abort", stop);
        resolve(c);
      };
      const read = adapter.reader();
      const decoder = new StringDecoder("utf8");
      let buffer = "";
      const line = (raw: string) => {
        if (!raw.trim()) return;
        let json: unknown;
        try {
          json = JSON.parse(raw);
        } catch {
          return;
        }
        if (!json || typeof json !== "object") return;
        for (const e of read(json as Record<string, unknown>)) apply(e);
        publish();
      };
      child.stdout.on("data", (d: Buffer) => {
        heard = Date.now();
        buffer += decoder.write(d);
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        if (buffer.length > MAX_LINE) buffer = "";
        lines.forEach(line);
      });
      child.stderr.on("data", (d: Buffer) => {
        stderr = (stderr + d.toString("utf8")).slice(-STDERR_TAIL);
        // The tool would open a browser and wait for a sign-in nobody asked for.
        if (adapter.needsLogin(stderr)) killTree(child);
      });
      for (const s of [child.stdout, child.stderr, child.stdin]) s.on("error", () => {});
      child.on("error", (e) => {
        run.error = e.message;
        finish(null);
      });
      onFinished(child, (c) => {
        line(buffer + decoder.end());
        finish(c);
      });
      child.stdin.end(input, "utf8");
      if (req.signal?.aborted || a.stopped) stop();
    });
    if (pending) clearTimeout(pending);
    // Killed or crashed, it never reported an end.
    meter.finish(meterId, null);

    const end = ended as { ok: boolean; usage?: RunUsage } | null;
    const reason = silent || timedOut || !end?.ok ? (adapter.reason?.(await readFile(logFile, "utf8").catch(() => "")) ?? null) : null;
    // It names the account and is of no use later.
    await rm(logFile, { force: true }).catch(() => null);
    if (req.kind === "task") await this.noteChanges(run, cwd, before, writer).catch(() => null);
    if (req.kind === "image" && run.threadId) run.images = await this.collectImages(run, adapter.imageDir(run.threadId, this.d.service.home, env), startedAt).catch(() => []);
    if (a.stopped) {
      run.status = "stopped";
      run.error = null;
    } else {
      const problem = adapter.needsLogin(stderr)
        ? m.notSignedIn(AGENT_NAMES[req.provider])
        : silent
          ? m.silent(Math.max(1, Math.round(silenceMs / 60_000)), reason)
        : timedOut
          ? m.timedOut(Math.round(LIMIT_MS[req.kind] / 60_000), reason)
          : !end || !end.ok
            ? run.error || reason || this.lastLine(stderr) || m.exit(code)
            : req.kind === "image" && !run.images.length
              ? m.noImage(run.answer.slice(0, 600))
              : req.kind !== "image" && !run.answer && run.denied.length
                ? m.onlyDenied
                : null;
      if (adapter.needsLogin(stderr) && req.provider !== "claude") this.d.service.forget(req.provider);
      run.status = problem ? "failed" : "done";
      // Warnings on the way of a run that worked are no error.
      run.error = problem;
    }
    run.endedAt = new Date(this.now()).toISOString();
    await this.write(run).catch(() => null);
    if (end?.usage) this.d.record?.(run, end.usage);
    this.d.emit({ ...run });
    void this.prune().catch(() => null);
    return { ...run };
  }

  private lastLine(stderr: string): string {
    return stripAnsi(stderr).split(/\r?\n/).map((l) => l.trim()).filter(Boolean).at(-1)?.slice(0, 500) ?? "";
  }

  /** Paths inside the folder become relative, in a list each of them; long commands are cut. */
  private shorten(detail: string, cwd: string, list = false): string {
    const short = (p: string) => (path.isAbsolute(p) ? this.relative(cwd, p) : null) ?? p;
    const s = (list ? detail.split(", ").map(short).join(", ") : short(detail)).replace(/\s+/g, " ").trim();
    return s.length > MAX_DETAIL ? `${s.slice(0, MAX_DETAIL)} …` : s;
  }

  private relative(cwd: string, file: string): string | null {
    const rel = path.relative(cwd, file);
    return !rel || rel.startsWith("..") || path.isAbsolute(rel) ? null : rel.split(path.sep).join("/");
  }

  /**
   * What the job changed, by comparing the folder before and after; also what its shell commands wrote.
   * What only a job at the same time reported as its own is left out; what both changed is named.
   */
  private async noteChanges(run: ProviderRun, cwd: string, before: string | null, { touched, peers }: Writer) {
    const after = before ? await this.d.git.worktreeTree(cwd).catch(() => null) : null;
    if (before && after) {
      run.files = await this.d.git.treeStats(cwd, before, after);
      run.snapshot = { cwd, from: before, to: after };
    } else {
      run.files = [...touched.values()].flatMap((f) => this.relative(cwd, f) ?? []).map((p) => ({ path: p, additions: null, deletions: null }));
    }
    if (peers.size) {
      const byPeer = (f: ProviderFile) => [...peers].some((p) => p.touched.has(samePath(path.resolve(cwd, f.path))));
      run.files = run.files.filter((f) => touched.has(samePath(path.resolve(cwd, f.path))) || !byPeer(f));
      run.shared = run.files.filter(byPeer).map((f) => f.path);
    }
    run.files.sort((a, b) => a.path.localeCompare(b.path));
  }

  async diff(id: string, file: string): Promise<FileDiff> {
    const run = await this.read(id);
    if (!run?.snapshot) throw new ForgeError("NOT_FOUND", tr().core.providers.runGone);
    return this.d.git.treeDiff(run.snapshot.cwd, run.snapshot.from, run.snapshot.to, file);
  }

  private async collectImages(run: ProviderRun, dir: string, since: number): Promise<GeneratedImage[]> {
    const names = (await readdir(dir, { withFileTypes: true }).catch(() => [])).filter((f) => f.isFile() && MEDIA[path.extname(f.name).toLowerCase()]);
    const found: Array<{ file: string; at: number }> = [];
    for (const f of names) {
      const file = path.join(dir, f.name);
      const s = await stat(file).catch(() => null);
      // A continued conversation still has the images of its earlier turns.
      if (s && s.mtimeMs >= since - 2000) found.push({ file, at: s.mtimeMs });
    }
    found.sort((a, b) => a.at - b.at);
    const images: GeneratedImage[] = [];
    for (const { file } of found) {
      const image = await this.keepImage({ ...run, images }, file);
      if (image) images.push(image);
    }
    return images;
  }

  /** Copies an image file into the run's folder. */
  private async keepImage(run: ProviderRun, file: string): Promise<GeneratedImage | null> {
    const provider = providerOf(run.provider);
    if (!provider) return null;
    const mediaType = MEDIA[path.extname(file).toLowerCase()];
    const data = mediaType ? await readFile(file).catch(() => null) : null;
    const size = data && imageSize(data);
    if (!mediaType || !data || !size) return null;
    const id = `${run.id}-${run.images.length + 1}`;
    await writeFile(this.imagePath(id, mediaType), data);
    return { id, provider, projectId: run.projectId, prompt: run.prompt, mediaType, width: size.width, height: size.height, bytes: data.length, createdAt: new Date(this.now()).toISOString(), savedAs: null };
  }

  private imagePath(id: string, mediaType: string): string {
    const cut = id.lastIndexOf("-");
    return path.join(this.folder(id.slice(0, cut)), `image${id.slice(cut)}${mediaType === "image/png" ? ".png" : mediaType === "image/webp" ? ".webp" : ".jpg"}`);
  }

  private write(run: ProviderRun) {
    return writeFile(path.join(this.folder(run.id), "run.json"), JSON.stringify(run));
  }

  private async read(id: string): Promise<ProviderRun | null> {
    const active = this.active.get(id);
    if (active) return { ...active.run };
    try {
      const run = JSON.parse(await readFile(path.join(this.folder(id), "run.json"), "utf8")) as ProviderRun;
      // FORGE ended while it ran: nobody finishes it any more.
      return run.status === "running" ? { ...run, status: "stopped" } : run;
    } catch {
      return null;
    }
  }

  /** All runs, newest first. */
  private async all(): Promise<ProviderRun[]> {
    const ids = [...new Set([...(await readdir(this.d.dir).catch(() => [] as string[])), ...this.active.keys()])].sort().reverse();
    return (await Promise.all(ids.map((id) => this.read(id)))).filter((r): r is ProviderRun => !!r);
  }

  private threads: Promise<Set<string>> | null = null;

  /** Conversations FORGE's own jobs left with the programs; they are none the user held in the terminal. */
  ownThreads(): Promise<Set<string>> {
    return (this.threads ??= this.all().then((runs) => new Set(runs.flatMap((r) => r.threadId ?? []))));
  }

  async byToolUse(sessionId: string, toolUseId: string): Promise<ProviderRun | null> {
    return (await this.all()).find((r) => r.sessionId === sessionId && r.toolUseId === toolUseId) ?? null;
  }

  async list(filter: { sessionId?: string; limit: number }): Promise<ProviderRun[]> {
    return (await this.all()).filter((r) => !filter.sessionId || r.sessionId === filter.sessionId).slice(0, filter.limit);
  }

  /** The last conversation of the session with this provider, to go on with it. */
  async lastThread(sessionId: string, provider: AgentId): Promise<string | null> {
    return (await this.all()).find((r) => r.sessionId === sessionId && r.provider === provider && r.kind !== "image" && r.status !== "running" && r.threadId)?.threadId ?? null;
  }

  async stop(id: string): Promise<ProviderRun> {
    const a = this.active.get(id);
    if (!a) {
      const run = await this.read(id);
      if (!run) throw new ForgeError("NOT_FOUND", tr().core.providers.runGone);
      return run;
    }
    a.stopped = true;
    if (a.child) killTree(a.child);
    return a.done;
  }

  /** The session's process ended: nobody waits for its jobs any more. */
  stopSession(sessionId: string) {
    for (const a of this.active.values()) if (a.run.sessionId === sessionId) void this.stop(a.run.id).catch(() => null);
  }

  async images(filter: { projectId?: string; limit: number }): Promise<GeneratedImage[]> {
    return (await this.all())
      .flatMap((r) => r.images)
      .filter((i) => !filter.projectId || i.projectId === filter.projectId)
      .slice(0, filter.limit);
  }

  private async findImage(imageId: string): Promise<{ run: ProviderRun; image: GeneratedImage; file: string }> {
    const run = await this.read(imageId.slice(0, imageId.lastIndexOf("-")));
    const image = run?.images.find((i) => i.id === imageId);
    if (!run || !image) throw new ForgeError("NOT_FOUND", tr().core.providers.imageGone);
    return { run, image, file: this.imagePath(image.id, image.mediaType) };
  }

  async imageFile(imageId: string): Promise<string> {
    return (await this.findImage(imageId)).file;
  }

  async readImage(imageId: string): Promise<{ mediaType: string; base64: string }> {
    const { image, file } = await this.findImage(imageId);
    try {
      return { mediaType: image.mediaType, base64: (await readFile(file)).toString("base64") };
    } catch {
      throw new ForgeError("NOT_FOUND", tr().core.providers.imageGone);
    }
  }

  /** An image a session of the provider made by itself, kept like one that was ordered: the chat card and the dialog show it. */
  async adoptImage(o: { provider: ProviderId; sessionId: string; projectId: string; toolUseId: string; file: string; prompt: string; model: string | null }): Promise<void> {
    const now = new Date(this.now()).toISOString();
    const run: ProviderRun = {
      id: `${this.now().toString(36)}-${randomBytes(4).toString("hex")}`,
      provider: o.provider,
      kind: "image",
      sessionId: o.sessionId,
      toolUseId: o.toolUseId,
      projectId: o.projectId,
      prompt: o.prompt.slice(0, 8000),
      model: o.model,
      status: "done",
      steps: [],
      stepCount: 0,
      answer: "",
      error: null,
      files: [],
      denied: [],
      images: [],
      snapshot: null,
      threadId: null,
      startedAt: now,
      endedAt: now,
    };
    await mkdir(this.folder(run.id), { recursive: true });
    const image = await this.keepImage(run, o.file);
    if (!image) return void (await rm(this.folder(run.id), { recursive: true, force: true }));
    run.images = [image];
    await this.write(run);
    this.d.emit({ ...run });
  }

  /** Copies an image to a path checked by resolveImageTarget, and remembers where it went. */
  async saveImage(imageId: string, target: string): Promise<void> {
    const { run, image, file } = await this.findImage(imageId);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(file, target);
    image.savedAs = target;
    await this.write(run);
    this.d.emit({ ...run });
  }

  async deleteImage(imageId: string): Promise<void> {
    const { run, image, file } = await this.findImage(imageId);
    await rm(file, { force: true });
    run.images = run.images.filter((i) => i.id !== image.id);
    await this.write(run);
    this.d.emit({ ...run });
  }

  /** Runs older than 30 days go, and all beyond the newest 300. Copies in projects stay. */
  async prune() {
    const ids = (await readdir(this.d.dir).catch(() => [] as string[])).sort().reverse();
    for (const [i, id] of ids.entries()) {
      if (this.active.has(id)) continue;
      const dir = this.folder(id);
      const s = await stat(dir).catch(() => null);
      if (s && (i >= MAX_KEPT || this.now() - s.mtimeMs > KEEP_MS)) await rm(dir, { recursive: true, force: true }).catch(() => null);
    }
  }

  async shutdown() {
    for (const a of this.active.values()) {
      a.stopped = true;
      if (a.child) killTree(a.child, { sync: true });
    }
  }
}
