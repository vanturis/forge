import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { connect, type Socket } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Standalone, type StandaloneOptions } from "../src/rpc/standalone.js";

interface Run {
  port: number;
  pid: number;
  key: string;
}

let dir: string;
let runFile: string;
let open: Array<{ close(): void }>;

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "forge-standalone-"));
  runFile = path.join(dir, "run", "sidecar.json");
  open = [];
});
afterEach(() => {
  for (const o of open) o.close();
  rmSync(dir, { recursive: true, force: true });
});

async function start(o: Partial<StandaloneOptions> = {}) {
  const lines: string[] = [];
  const onQuit = vi.fn();
  const s = new Standalone({ runFile, script: "sidecar.mjs", version: "2.0.1", protocol: "abc", onLine: (l) => lines.push(l), onAttach: () => {}, working: () => false, onQuit, log: () => {}, lookMs: 10, ...o });
  await s.listen();
  open.push(s);
  return { s, lines, onQuit, run: JSON.parse(readFileSync(runFile, "utf8")) as Run };
}

function window(run: Run, key = run.key) {
  const socket: Socket = connect(run.port, "127.0.0.1");
  let text = "";
  let closed = false;
  socket.setEncoding("utf8");
  socket.on("data", (d: string) => (text += d));
  socket.on("close", () => (closed = true));
  socket.on("error", () => {});
  socket.write(key + "\n");
  open.push({ close: () => socket.destroy() });
  return { socket, got: () => text.split("\n").filter(Boolean), closed: () => closed };
}

describe("standalone sidecar", () => {
  it("welcomes a window with the key and carries lines both ways", async () => {
    const { s, lines, run } = await start({ onAttach: () => s0?.write("ready") });
    const s0: Standalone | null = s;
    const w = window(run);
    await vi.waitFor(() => expect(w.got()).toEqual(['{"forge":"hello","version":"2.0.1","protocol":"abc"}', "ready"]));
    // Large lines arrive in pieces, and umlauts can be cut in the middle.
    const big = "ü".repeat(700_000);
    w.socket.write(`one\n${big}\ntwo\n`);
    await vi.waitFor(() => expect(lines).toHaveLength(3));
    expect(lines[1] === big && lines[0] === "one" && lines[2] === "two").toBe(true);
  });

  it("turns strangers away", async () => {
    const { lines, run } = await start();
    const wrong = window(run, "x".repeat(64));
    const http = window(run, "GET / HTTP/1.1\r\nHost: 127.0.0.1");
    await vi.waitFor(() => expect(wrong.closed() && http.closed()).toBe(true));
    expect([wrong.got(), http.got(), lines]).toEqual([[], [], []]);
  });

  it("goes on working for the next window when one disappears", async () => {
    let working = true;
    const { onQuit, run } = await start({ working: () => working, lingerMs: 50 });
    const first = window(run);
    await vi.waitFor(() => expect(first.got()).toHaveLength(1));
    first.socket.destroy();
    await new Promise((r) => setTimeout(r, 200));
    expect(onQuit).not.toHaveBeenCalled();
    const second = window(run);
    await vi.waitFor(() => expect(second.got()).toHaveLength(1));
    // Without a window and without work it ends by itself.
    working = false;
    await new Promise((r) => setTimeout(r, 150));
    expect(onQuit).not.toHaveBeenCalled();
    second.socket.destroy();
    await vi.waitFor(() => expect(onQuit).toHaveBeenCalledTimes(1));
  });

  it("ends when the last window quits, not while another one is there", async () => {
    const { onQuit, run, s } = await start({ working: () => true });
    const [a, b] = [window(run), window(run)];
    await vi.waitFor(() => expect([...a.got(), ...b.got()]).toHaveLength(2));
    a.socket.write('{"forge":"quit"}\n');
    await vi.waitFor(() => expect(a.closed()).toBe(true));
    expect(a.got().at(-1)).toBe('{"forge":"stays"}');
    expect(onQuit).not.toHaveBeenCalled();
    b.socket.write('{"forge":"quit"}\n');
    await vi.waitFor(() => expect(onQuit).toHaveBeenCalledTimes(1));
    s.close();
    expect(existsSync(runFile)).toBe(false);
  });

  it("leaves the run file of a newer sidecar alone", async () => {
    const { s } = await start();
    writeFileSync(runFile, JSON.stringify({ port: 1, pid: process.pid + 1, key: "k" }));
    s.close();
    expect(existsSync(runFile)).toBe(true);
  });

  it("in development ends with its window, whatever runs", async () => {
    const { onQuit, run } = await start({ working: () => true, lingerMs: 0 });
    await new Promise((r) => setTimeout(r, 50));
    expect(onQuit).not.toHaveBeenCalled();
    const w = window(run);
    await vi.waitFor(() => expect(w.got()).toHaveLength(1));
    w.socket.destroy();
    await vi.waitFor(() => expect(onQuit).toHaveBeenCalledTimes(1));
  });
});
