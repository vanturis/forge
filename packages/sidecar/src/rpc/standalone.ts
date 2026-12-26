import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import path from "node:path";

/** After a crash of the window nobody may come back: without work the sidecar ends after this long. */
export const LINGER_MS = 10 * 60_000;
const LOOK_MS = 15_000;
/** Longest first line taken from a stranger, and how long one may take for it. */
const MAX_KEY = 256;
const KEY_MS = 5_000;

export interface StandaloneOptions {
  /** port, process id and key for the window, readable only by this user */
  runFile: string;
  /** the running program; a window does not use a sidecar whose program is gone */
  script: string;
  version: string;
  protocol: string;
  onLine: (line: string) => void;
  /** a window is there and gets everything written from now on */
  onAttach: () => void;
  /** something runs that must not stop only because no window is open */
  working: () => boolean;
  /** the last window quit, or none came back and nothing is left to do */
  onQuit: () => void;
  log: (msg: string) => void;
  lingerMs?: number;
  lookMs?: number;
}

/**
 * The sidecar as a process of its own. The window (sidecar.rs) connects over loopback, sends the key as
 * its first line and gets `{"forge":"hello"}`; after that both sides exchange protocol lines. A window
 * that quits says `{"forge":"quit"}`. One that only disappears (crash, hang, restart for an update)
 * leaves everything running for the next one.
 */
export class Standalone {
  private readonly key = randomBytes(32).toString("hex");
  private readonly windows = new Set<Socket>();
  private server: Server | null = null;
  private look: ReturnType<typeof setInterval> | null = null;
  private aloneSince: number;
  private seen = false;
  private done = false;

  constructor(
    private readonly o: StandaloneOptions,
    private readonly now: () => number = Date.now,
  ) {
    this.aloneSince = now();
  }

  listen(): Promise<number> {
    const server = createServer((s) => this.greet(s));
    this.server = server;
    return new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen({ host: "127.0.0.1", port: 0, exclusive: true }, () => {
        server.off("error", reject);
        server.on("error", (e) => this.o.log(`Verbindung: ${e.message}`));
        const { port } = server.address() as { port: number };
        mkdirSync(path.dirname(this.o.runFile), { recursive: true });
        // Renamed into place: the window must never read half a file.
        const tmp = `${this.o.runFile}.${process.pid}`;
        writeFileSync(tmp, JSON.stringify({ port, pid: process.pid, key: this.key, script: this.o.script }), { mode: 0o600 });
        renameSync(tmp, this.o.runFile);
        this.look = setInterval(() => this.checkAlone(), this.o.lookMs ?? LOOK_MS);
        resolve(port);
      });
    });
  }

  /** One protocol line for every window. Without a window it is dropped: the next one loads its state anew. */
  write(line: string) {
    for (const s of this.windows) s.write(line + "\n");
  }

  close() {
    this.done = true;
    if (this.look) clearInterval(this.look);
    this.server?.close();
    for (const s of this.windows) s.destroy();
    this.windows.clear();
    try {
      // A newer sidecar may have written its own already.
      if ((JSON.parse(readFileSync(this.o.runFile, "utf8")) as { pid?: number }).pid === process.pid) rmSync(this.o.runFile);
    } catch {
      // Already gone.
    }
  }

  private greet(socket: Socket) {
    socket.setNoDelay(true);
    socket.setEncoding("utf8");
    socket.on("error", () => socket.destroy());
    const timer = setTimeout(() => socket.destroy(), KEY_MS);
    let known = false;
    // Pieces of an unfinished line; joined once, a pasted file must not be copied for every packet.
    let parts: string[] = [];
    let waiting = 0;
    const onLine = (line: string) => {
      if (known) return this.take(socket, line);
      if (!this.matches(line)) return void socket.destroy();
      known = true;
      this.seen = true;
      clearTimeout(timer);
      this.windows.add(socket);
      socket.write(JSON.stringify({ forge: "hello", version: this.o.version, protocol: this.o.protocol }) + "\n");
      this.o.onAttach();
    };
    socket.on("data", (chunk: string) => {
      let from = 0;
      for (let at = chunk.indexOf("\n"); at >= 0; at = chunk.indexOf("\n", from)) {
        parts.push(chunk.slice(from, at));
        const line = parts.length === 1 ? parts[0]! : parts.join("");
        parts = [];
        waiting = 0;
        from = at + 1;
        onLine(line);
        if (socket.destroyed) return;
      }
      if (from < chunk.length) {
        parts.push(chunk.slice(from));
        waiting += chunk.length - from;
        if (!known && waiting > MAX_KEY) socket.destroy();
      }
    });
    socket.on("close", () => {
      clearTimeout(timer);
      if (this.windows.delete(socket)) this.left();
    });
  }

  private matches(line: string): boolean {
    const given = Buffer.from(line);
    const key = Buffer.from(this.key);
    return given.length === key.length && timingSafeEqual(given, key);
  }

  private take(socket: Socket, line: string) {
    if (line !== '{"forge":"quit"}') return this.o.onLine(line);
    if (this.windows.size > 1) {
      // Another FORGE uses the same sidecar.
      this.windows.delete(socket);
      socket.end('{"forge":"stays"}\n');
      return;
    }
    this.quit();
  }

  private left() {
    if (this.windows.size || this.done) return;
    this.aloneSince = this.now();
    this.o.log("Kein Fenster mehr verbunden, laufende Arbeit geht weiter");
    this.checkAlone();
  }

  private checkAlone() {
    if (this.windows.size || this.done) return;
    const linger = this.o.lingerMs ?? LINGER_MS;
    // 0 (development): ends with its window, whatever runs.
    if (linger === 0) return this.seen ? this.quit() : undefined;
    if (this.o.working()) this.aloneSince = this.now();
    else if (this.now() - this.aloneSince >= linger) this.quit();
  }

  private quit() {
    if (this.done) return;
    this.done = true;
    this.o.onQuit();
  }
}
