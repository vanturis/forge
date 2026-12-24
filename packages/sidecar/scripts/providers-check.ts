/**
 * What is new in the programs FORGE works with since somebody last went through them: `pnpm providers:check`.
 * Compares each installed program with provider-surface/<id>.json (commands, options, protocol), says what FORGE
 * uses that is gone, lists the features FORGE has switched off for it, and prints its changelog since then.
 * Nothing here runs a model, so it costs nothing of anybody's plan.
 *
 *   pnpm providers:check                 all of them, changelog lines that sound relevant
 *   pnpm providers:check codex --full    one of them, with its whole changelog
 *   pnpm providers:check codex --accept  its state now counts as gone through
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { AGENT_FEATURES, AGENT_IDS, AGENT_NAMES, type AgentFeatures, type AgentId } from "@forge/protocol";
import { JsonRpc } from "../src/agents/json-rpc.js";
import { locateClaude } from "../src/claude/environment.js";
import { compareVersions, parseVersion } from "../src/claude/update.js";
import { ADAPTERS } from "../src/providers/index.js";
import { providerEnv } from "../src/providers/provider-service.js";
import { run, which } from "../src/util/proc.js";

type Surface = Record<string, string[]>;
interface Reviewed {
  version: string;
  reviewedAt: string;
  surface: Surface;
}
interface Change {
  version: string;
  text: string;
}
interface Probe {
  locate(): string | null;
  surface(program: string): Promise<Surface>;
  /** newest first; `since` only saves work, what is older is dropped anyway */
  changelog(program: string, since: string | null): Promise<Change[]>;
  /** what of the surface FORGE's own code names, so a program that dropped it is noticed */
  used?(source: string): Surface;
}

const ROOT = path.join(import.meta.dirname, "..");
const DIR = path.join(ROOT, "provider-surface");
const env = providerEnv();
const TIMEOUT_MS = 30_000;
/** Lines of a changelog that may concern what FORGE does with a program. */
const RELEVANT = /\bacp\b|app-server|agent client|protocol|sdk|headless|hook|permission|approv|sandbox|steer|queue|background|resume|fork|session\/|thread\/|turn\/|remote.control|mcp|plugin|skill|effort|reasoning|fast mode|service tier|model|usage|quota|rate limit|subagent|compact|slash command|image|breaking|deprecat|remov/i;

const ask = async (program: string, args: string[], timeoutMs = TIMEOUT_MS) => {
  const r = await run(program, args, { env, timeoutMs, maxBytes: 16 * 1024 * 1024 });
  return `${r.stdout}\n${r.stderr}`;
};
/** One entry per pull request below the summary: only what touches FORGE's own way in. */
const PULL_REQUEST = /^[-*]\s*#\d+/;
const CLOSE = /app-server|approv|permission|hook|steer|sandbox|protocol|breaking|remov|thread|background terminal|remote control/i;
const relevant = (line: string) => (PULL_REQUEST.test(line) ? CLOSE : RELEVANT).test(line);
const sorted = (items: Iterable<string>) => [...new Set(items)].sort();
const flagsIn = (help: string) => sorted([...help.matchAll(/^\s{1,10}(?:-\w,?\s+)?(--?[a-z][\w-]*)/gm)].map((m) => m[1]!));
/** "  name   what it does" below a heading that speaks of commands */
const commandsIn = (help: string) => sorted([...(/^(?:Available )?(?:sub)?commands:\s*\n([\s\S]*?)(?:\n\S|(?![\s\S]))/im.exec(help)?.[1] ?? "").matchAll(/^\s{2,4}([a-z][\w-]*)(?=[\s|]|$)/gm)].map((m) => m[1]!));
const located = (id: keyof typeof ADAPTERS) => () => ADAPTERS[id].candidates(os.homedir(), process.platform, env).find((c) => existsSync(c)) ?? which(ADAPTERS[id].program, env.PATH ?? env.Path);
async function fetchText(url: string): Promise<string> {
  const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: "application/json, text/plain, */*" } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.text();
}
/** Sections that start with a line naming only a version ("1.6.4:", "## 2.1.358"). */
function sections(text: string): Change[] {
  const parts = text.split(/^(?:#+\s*)?v?(\d+\.\d+\.\d+)\b[^\n]*$/m);
  return parts.slice(1).flatMap((v, i, all) => (i % 2 === 0 ? [{ version: v, text: (all[i + 1] ?? "").trim() }] : []));
}
/** {a:{b:true}} as "a.b" */
const keysOf = (v: unknown, at = ""): string[] => (v && typeof v === "object" && !Array.isArray(v) ? Object.entries(v).flatMap(([k, x]) => (Object.keys((x as object) ?? {}).length && typeof x === "object" && !Array.isArray(x) ? keysOf(x, `${at}${k}.`) : [`${at}${k}`])) : []);

/** Every program FORGE knows has to be here, so a new provider is asked the same. */
const PROBES: Record<AgentId, Probe> = {
  claude: {
    locate: () => locateClaude(null),
    surface: async (program) => {
      const help = await ask(program, ["--help"]);
      return { commands: commandsIn(help), options: flagsIn(help) };
    },
    changelog: async () => sections(await fetchText("https://raw.githubusercontent.com/anthropics/claude-code/refs/heads/main/CHANGELOG.md")),
  },
  codex: {
    locate: located("codex"),
    surface: async (program) => {
      const out = mkdtempSync(path.join(os.tmpdir(), "forge-codex-"));
      try {
        const [help] = await Promise.all([ask(program, ["--help"]), ask(program, ["app-server", "generate-ts", "--experimental", "--out", out])]);
        const methods = (file: string) => sorted([...(existsSync(path.join(out, file)) ? readFileSync(path.join(out, file), "utf8") : "").matchAll(/"method":\s*"([^"]+)"/g)].map((m) => m[1]!));
        return { commands: commandsIn(help), options: flagsIn(help), requests: methods("ClientRequest.ts"), questions: methods("ServerRequest.ts"), notifications: methods("ServerNotification.ts") };
      } finally {
        rmSync(out, { recursive: true, force: true });
      }
    },
    changelog: async () => (JSON.parse(await fetchText("https://api.github.com/repos/openai/codex/releases?per_page=40")) as Array<{ tag_name: string; prerelease: boolean; body: string | null }>).filter((r) => !r.prerelease).flatMap((r) => (parseVersion(r.tag_name) ? [{ version: parseVersion(r.tag_name)!, text: r.body ?? "" }] : [])),
    used: (source) => ({ requests: sorted([...source.matchAll(/\.call\(\s*"((?:[a-zA-Z]+\/)+[a-zA-Z]+)"/g)].map((m) => m[1]!).filter((m) => !m.startsWith("session/"))) }),
  },
  antigravity: {
    locate: located("antigravity"),
    surface: async (program) => {
      const hello = async () => {
        const rpc = new JsonRpc({ program, args: ["acp"], cwd: os.homedir(), env, onNotify: () => {}, onRequest: () => Promise.reject(new Error("not supported")), onExit: () => {} });
        try {
          return await rpc.call("initialize", { protocolVersion: 1, clientInfo: { name: "forge", title: "FORGE", version: "1" }, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false } }, TIMEOUT_MS);
        } finally {
          rpc.kill();
        }
      };
      const [help, acp, h] = await Promise.all([ask(program, ["--help"]), ask(program, ["acp", "--help"]), hello()]);
      return { commands: commandsIn(help), options: flagsIn(help), acpOptions: flagsIn(acp), acp: sorted(keysOf(h.agentCapabilities)) };
    },
    changelog: async (program) => sections(await ask(program, ["changelog"])),
  },
};

function sourceOf(dir: string): string {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".ts"))
    .map((f) => readFileSync(path.join(dir, f), "utf8"))
    .join("\n");
}

async function check(id: AgentId, source: string, o: { full: boolean; accept: boolean }): Promise<{ report: string; broken: boolean }> {
  const out = [`# ${AGENT_NAMES[id]}`];
  const probe = PROBES[id];
  const program = probe.locate();
  if (!program) return { report: [...out, "Not installed here, so NOT CHECKED."].join("\n"), broken: false };
  const file = path.join(DIR, `${id}.json`);
  const old = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Reviewed) : null;
  const [version, surface] = await Promise.all([ask(program, ["--version"]).then(parseVersion), probe.surface(program)]);
  if (!version) throw new Error(`${program} --version names no version`);
  const empty = Object.entries(surface).filter(([, items]) => !items.length).map(([kind]) => kind);
  out.push(`Installed ${version}, last gone through ${old ? `${old.version} on ${old.reviewedAt}` : "never"}.`);
  // An empty list is a probe that no longer understands the program, not a program without anything.
  if (empty.length) out.push(`\nCOULD NOT READ: ${empty.join(", ")}. The probe in scripts/providers-check.ts has to be adapted.`);

  for (const [kind, items] of Object.entries(surface)) {
    const before = old?.surface[kind];
    if (!before) continue;
    const fresh = items.filter((x) => !before.includes(x));
    const gone = before.filter((x) => !items.includes(x));
    if (fresh.length) out.push(`\n## New ${kind}\n${fresh.map((x) => `- ${x}`).join("\n")}`);
    if (gone.length) out.push(`\n## Gone ${kind}\n${gone.map((x) => `- ${x}`).join("\n")}`);
  }
  const missing = Object.entries(probe.used?.(source) ?? {}).flatMap(([kind, items]) => items.filter((x) => surface[kind]?.length && !surface[kind].includes(x)));
  if (missing.length) out.push(`\n## FORGE USES, BUT THE PROGRAM NO LONGER HAS\n${missing.map((x) => `- ${x}`).join("\n")}`);

  const off = (Object.entries(AGENT_FEATURES[id]) as Array<[keyof AgentFeatures, unknown]>).filter(([, v]) => v === false).map(([k]) => k);
  if (off.length) out.push(`\n## Switched off in AGENT_FEATURES: does it have them by now?\n${off.map((x) => `- ${x}`).join("\n")}`);

  const news = (await probe.changelog(program, old?.version ?? null).catch((e: unknown) => (out.push(`\nCOULD NOT READ the changelog: ${e instanceof Error ? e.message : String(e)}`), []))).filter((c) => (old ? compareVersions(c.version, old.version) > 0 : c.version === version) && compareVersions(c.version, version) <= 0);
  for (const c of news) {
    const lines = c.text.split("\n").map((l) => l.trim()).filter((l) => l && (o.full || relevant(l)));
    out.push(`\n## Changelog ${c.version}${o.full ? "" : " (lines that may matter to FORGE)"}\n${lines.join("\n") || "nothing"}`);
  }
  if (o.accept) {
    if (empty.length) throw new Error(`${AGENT_NAMES[id]}: ${empty.join(", ")} could not be read, so this is no state to compare with`);
    writeFileSync(file, `${JSON.stringify({ version, reviewedAt: new Date().toISOString().slice(0, 10), surface } satisfies Reviewed, null, 1)}\n`);
    out.push(`\nNow counts as gone through: ${version}`);
  }
  return { report: out.join("\n"), broken: missing.length > 0 || empty.length > 0 };
}

const args = process.argv.slice(2).filter((a) => a !== "--");
const wanted = args.filter((a) => !a.startsWith("--"));
const unknown = wanted.filter((a) => !(AGENT_IDS as readonly string[]).includes(a));
if (unknown.length) {
  console.error(`Unknown: ${unknown.join(", ")}. There are ${AGENT_IDS.join(", ")}.`);
  process.exit(2);
}
const source = sourceOf(path.join(ROOT, "src"));
const results = await Promise.all(
  AGENT_IDS.filter((id) => !wanted.length || wanted.includes(id)).map((id) =>
    check(id, source, { full: args.includes("--full"), accept: args.includes("--accept") }).catch((e: unknown) => ({ report: `# ${AGENT_NAMES[id]}\nCHECK FAILED: ${e instanceof Error ? e.message : String(e)}`, broken: true })),
  ),
);
console.log(results.map((r) => r.report).join("\n\n"));
process.exit(results.some((r) => r.broken) ? 1 : 0);
