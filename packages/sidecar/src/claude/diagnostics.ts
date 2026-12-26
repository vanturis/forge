import { readFile } from "node:fs/promises";
import os from "node:os";
import { planName, type Diagnostics, type ToolCheck } from "@forge/protocol";
import { run } from "../util/proc.js";
import { tr } from "../i18n/index.js";
import { resolveTool } from "../util/tools.js";
import { claudeJsonPath } from "../util/paths.js";
import { locateClaude, sessionEnv } from "./environment.js";

async function versionOf(bin: string | null, args: string[], env?: NodeJS.ProcessEnv, bundled = false): Promise<ToolCheck> {
  if (!bin) return { found: false, bundled, version: null, path: null, error: tr().core.claude.notFound };
  const r = await run(bin, args, { timeoutMs: 15_000, env });
  if (r.spawnError) return { found: false, bundled, version: null, path: bin, error: r.spawnError.message };
  if (r.code !== 0) return { found: true, bundled, version: null, path: bin, error: (r.stderr || r.stdout).trim().slice(0, 300) };
  return { found: true, bundled, version: r.stdout.trim().split("\n")[0] ?? null, path: bin, error: null };
}

const NOT_CHECKED: Diagnostics["auth"] = {
  checked: false,
  loggedIn: false,
  authMethod: null,
  subscriptionType: null,
  rateLimitTier: null,
  apiProvider: null,
  error: null,
};

/**
 * Rate limit tier of the Claude account (e.g. `default_claude_max_20x`). `claude auth status` does not
 * report it; Claude Code keeps it in `oauthAccount` of .claude.json. Only this one field is read.
 */
export async function readRateLimitTier(file = claudeJsonPath()): Promise<string | null> {
  try {
    const j = JSON.parse(await readFile(file, "utf8")) as { oauthAccount?: Record<string, unknown> };
    const a = j.oauthAccount ?? {};
    const tier = a.userRateLimitTier ?? a.organizationRateLimitTier;
    return typeof tier === "string" && tier ? tier : null;
  } catch {
    return null;
  }
}

/**
 * Claude plan of the signed-in account for the usage statistics ("ultra", "max", "pro", "team" ...),
 * from `oauthAccount` of .claude.json; null without a claude.ai login. Reads no identifying fields and
 * starts no process, so it can run with every report.
 */
export async function readPlan(file = claudeJsonPath()): Promise<string | null> {
  try {
    const j = JSON.parse(await readFile(file, "utf8")) as { oauthAccount?: Record<string, unknown> };
    const a = j.oauthAccount ?? {};
    const type = typeof a.organizationType === "string" ? a.organizationType.toLowerCase().replace(/^claude_/, "") : "";
    const tier = a.userRateLimitTier ?? a.organizationRateLimitTier;
    return planKey(type, typeof tier === "string" ? tier : null);
  } catch {
    return null;
  }
}

function planKey(type: string, tier: string | null): string | null {
  if (!/^[a-z0-9_]{1,24}$/.test(type)) return null;
  return type === "max" ? planName("max", tier).toLowerCase().replace(" ", "_") : type;
}

/**
 * The plan for the statistics. .claude.json only has it once Claude Code fetched the profile, and many
 * Pro and Team accounts have the field empty; `claude auth status` knows it from the login itself.
 */
export async function readPlanOrAuth(claudeBin: string | null, env: Record<string, string>, file = claudeJsonPath()): Promise<string | null> {
  const plan = await readPlan(file);
  if (plan || !claudeBin) return plan;
  const auth = await readAuth(claudeBin, env);
  return auth.subscriptionType ? planKey(auth.subscriptionType.toLowerCase(), auth.rateLimitTier ?? null) : null;
}

/** Sign-in state as `claude auth status` reports it. */
export async function readAuth(claudeBin: string, env: Record<string, string>): Promise<Diagnostics["auth"]> {
  const auth = { ...NOT_CHECKED };
  const r = await run(claudeBin, ["auth", "status"], { timeoutMs: 20_000, env });
  auth.checked = true;
  try {
    // Only non-identifying fields are kept; email and org are dropped on purpose.
    const j = JSON.parse(r.stdout) as Record<string, unknown>;
    auth.loggedIn = j.loggedIn === true;
    auth.authMethod = typeof j.authMethod === "string" ? j.authMethod : null;
    auth.subscriptionType = typeof j.subscriptionType === "string" ? j.subscriptionType : null;
    auth.apiProvider = typeof j.apiProvider === "string" ? j.apiProvider : null;
    if (auth.loggedIn && auth.subscriptionType) auth.rateLimitTier = await readRateLimitTier();
  } catch {
    auth.error = (r.stderr || r.stdout).trim().slice(0, 300) || tr().core.claude.authUnreadable;
  }
  return auth;
}

/** The sign-in in the form the diagnostics have for every program. */
export function signInOf(auth: Diagnostics["auth"]): Diagnostics["agents"][number]["signIn"] {
  const loggedIn = auth.checked && !auth.error ? auth.loggedIn : null;
  const method = auth.authMethod === "claude.ai" ? "account" : /api.?key/i.test(auth.authMethod ?? "") ? "apiKey" : auth.authMethod;
  return { loggedIn, method: loggedIn ? method : null, plan: loggedIn && auth.subscriptionType ? planName(auth.subscriptionType, auth.rateLimitTier) : null, error: auth.error };
}

export async function collectDiagnostics(opts: {
  claudePathSetting: string | null;
  dataDir: string;
}): Promise<Omit<Diagnostics, "agents">> {
  const env = sessionEnv();
  const claudeBin = locateClaude(opts.claudePathSetting);
  const gitTool = resolveTool("git");
  const ghTool = resolveTool("gh");
  const ghBin = ghTool?.path ?? null;
  const pythonTool = resolveTool("python");

  const [claude, git, gh, python] = await Promise.all([
    versionOf(claudeBin, ["--version"], env),
    versionOf(gitTool?.path ?? null, ["--version"], undefined, gitTool?.bundled),
    versionOf(ghBin, ["--version"], undefined, ghTool?.bundled),
    versionOf(pythonTool?.path ?? null, ["--version"], undefined, pythonTool?.bundled),
  ]);

  const auth = claude.found && claudeBin ? await readAuth(claudeBin, env) : NOT_CHECKED;

  let ghAuth: boolean | null = null;
  if (gh.found && ghBin) {
    const r = await run(ghBin, ["auth", "status"], { timeoutMs: 15_000 });
    ghAuth = r.code === 0;
  }

  return {
    platform: `${os.type()} ${os.release()} (${process.arch})`,
    nodeVersion: process.version,
    dataDir: opts.dataDir,
    claude,
    auth,
    git,
    gh: { ...gh, authenticated: ghAuth },
    python,
  };
}
