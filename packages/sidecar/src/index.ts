import { createInterface } from "node:readline";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { Standalone } from "./rpc/standalone.js";
import { PROTOCOL } from "./util/build-info.js";
import { dataDir } from "./util/paths.js";

const VERSION = "0.1.0";

const log = (msg: string) => {
  process.stderr.write(`[forge-sidecar] ${msg}\n`);
};

// The desktop shell passes a run file: the sidecar is a process of its own then and talks over a
// socket. Without one (tests, development from the source) it speaks on stdin and stdout.
const runFile = process.env.FORGE_RUN_FILE;
const linger = process.env.FORGE_LINGER;
// Not for the sessions: a FORGE built and started in one must not take this sidecar's place.
delete process.env.FORGE_RUN_FILE;
delete process.env.FORGE_LINGER;

// A fatal error of Node itself (out of memory, a failed assertion) runs no handler of ours; without this
// report nothing tells what it was. One file next to the log, the last crash wins.
if (runFile) {
  process.report.directory = path.dirname(runFile);
  process.report.filename = "sidecar-crash.json";
  process.report.compact = true;
  process.report.excludeEnv = true;
  process.report.reportOnFatalError = true;
}

let standalone: Standalone | null = null;
// stdout carries the protocol exclusively; everything else goes to stderr.
const write = (line: string) => {
  if (runFile) standalone?.write(line);
  else process.stdout.write(line + "\n");
};

const app = createApp({ dataDir: dataDir(), write, log });

let shuttingDown = false;
async function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    await app.shutdown();
  } catch (e) {
    log(`Fehler beim Beenden: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    standalone?.close();
    process.exit(code);
  }
}

const ready = () => app.server.emit({ event: "sidecar.ready", payload: { version: VERSION } });

process.on("SIGTERM", () => void shutdown(0));
process.on("SIGINT", () => void shutdown(0));
// macOS and Linux: children run in process groups of their own (GROUP_SPAWN), so nothing but this
// shutdown ends them; a closed terminal of a development start must lead here as well.
if (process.platform !== "win32") process.on("SIGHUP", () => void shutdown(0));
process.on("uncaughtException", (e) => {
  log(`uncaughtException: ${e.stack ?? e.message}`);
});
process.on("unhandledRejection", (e) => {
  log(`unhandledRejection: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
});

if (runFile) {
  standalone = new Standalone({
    runFile,
    script: fileURLToPath(import.meta.url),
    version: process.env.FORGE_APP_VERSION ?? "",
    protocol: PROTOCOL,
    onLine: (line) => void app.server.handleLine(line),
    onAttach: ready,
    working: () => app.working() > 0,
    onQuit: () => void shutdown(0),
    log,
    ...(linger ? { lingerMs: Number(linger) } : {}),
  });
  standalone.listen().catch((e: unknown) => {
    log(`Keine Verbindung möglich: ${e instanceof Error ? e.message : String(e)}`);
    void shutdown(1);
  });
} else {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", (line) => {
    void app.server.handleLine(line);
  });
  // Whoever started the sidecar closing stdin means it is gone: clean up child processes.
  rl.on("close", () => void shutdown(0));
  ready();
}
log(`bereit (Node ${process.version})`);
