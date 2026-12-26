import type { AgentId, ModelTokens, ProviderId, ProviderModel, ProviderStepKind } from "@forge/protocol";

export interface Command {
  command: string;
  args: string[];
  env?: Record<string, string>;
}

export interface ProviderJob {
  prompt: string;
  /** false: the provider can only read; true: it may also change files inside `cwd` */
  write: boolean;
  /** makes an image; the prompt describes it */
  image: boolean;
  model: string | null;
  effort: string | null;
  /** for the helpers the program starts by itself */
  subagentEffort: string | null;
  /** conversation of the provider to go on with */
  threadId: string | null;
  /** image files for the prompt, names inside `cwd` */
  references: string[];
}

/** Tokens of a whole run, as the program reports them at its end. */
export interface RunUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  /** Claude Code splits them by model and knows the cost */
  models?: Record<string, ModelTokens>;
}

const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);

/** From the program's own field names. `cachedInside`: its input tokens include those read from the cache. */
export function runUsage(raw: unknown, names: { cacheRead: string; cacheWrite?: string }, cachedInside: boolean): RunUsage | undefined {
  const u = obj(raw);
  if (!Object.keys(u).length) return undefined;
  const cacheReadTokens = count(u[names.cacheRead]);
  const cacheWriteTokens = names.cacheWrite ? count(u[names.cacheWrite]) : 0;
  const input = count(u.input_tokens);
  return { inputTokens: cachedInside ? Math.max(0, input - cacheReadTokens - cacheWriteTokens) : input, outputTokens: count(u.output_tokens), cacheReadTokens, cacheWriteTokens };
}

/** What a provider's output says, in words of FORGE; later sessions with other providers build on the same. */
export type ProviderEvent =
  | { type: "thread"; id: string }
  /** the answer so far; replaces the earlier text */
  | { type: "text"; text: string }
  /** a new step, or with a known id the end of one */
  | { type: "step"; id: string; kind: ProviderStepKind; detail: string; failed?: boolean }
  | { type: "file"; path: string }
  | { type: "denied"; what: string }
  | { type: "error"; message: string }
  /** the turn ended; answer null keeps the text collected so far */
  | { type: "end"; ok: boolean; answer: string | null; usage?: RunUsage };

/** Plan and limits as the tool reports them; the service words the windows. */
export interface ProviderAccount {
  plan: string | null;
  account: string | null;
  windows: Array<{ minutes: number | null; /** the models it counts for; null: all */ scope: string | null; utilization: number; resetsAt: string | null }>;
}

/** How an adapter asks its tool something outside a run. */
export interface ToolAccess {
  path: string;
  env: Record<string, string>;
  home: string;
  ask(args: string[]): Promise<{ code: number | null; stdout: string }>;
}

/** Turns the lines of one run into events; keeps state between lines. */
export type LineReader = (line: Record<string, unknown>) => ProviderEvent[];

/** How a job runs in a program and what its output says. Claude Code is one too, when another provider leads. */
export interface RunAdapter {
  id: AgentId;
  /** the arguments of a run; `input` goes to stdin, so the prompt shows in no process list and has no length limit */
  run(job: ProviderJob, ctx: { platform: NodeJS.Platform; home: string; cwd: string; env: NodeJS.ProcessEnv; /** the tool may write its log there; deleted after the run */ logFile: string }): { args: string[]; input: string };
  reader(): LineReader;
  /** where the tool leaves the images of a conversation */
  imageDir(threadId: string, home: string, env: NodeJS.ProcessEnv): string;
  /** why the vendor's service refused, from the tool's log */
  reason?(log: string): string | null;
  /** true for a line on stderr that says nobody is signed in */
  needsLogin(stderr: string): boolean;
}

export interface ProviderAdapter extends RunAdapter {
  id: ProviderId;
  /** name of the program on PATH */
  program: string;
  /** where the official installer puts the program */
  candidates(home: string, platform: NodeJS.Platform, env: NodeJS.ProcessEnv): string[];
  install(platform: NodeJS.Platform): Command;
  loginArgs: string[];
  logoutArgs: string[];
  /** exits with 0 when signed in */
  statusArgs: string[];
  /** whether that answer names an API key instead of the vendor's account; without it the program only knows accounts */
  signedInByKey?(answer: string): boolean;
  /** lists the models, and how to read the answer */
  modelArgs: string[];
  parseModels(stdout: string): ProviderModel[];
  /** brings the program up to date by itself; says so and ends with 0 when there is nothing newer */
  updateArgs: string[];
  /** the newest version, where the program can say it without updating */
  latest?: { args: string[]; parse(stdout: string): string | null };
  /** plan and limits, from what the tool offers officially */
  account(tool: ToolAccess): Promise<ProviderAccount>;
}

export const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
export const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** The model as somebody says it ("Luna") among those of the provider; unknown ones go through as they are. */
export function modelNamed(said: string, models: readonly ProviderModel[]): string {
  const plain = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
  return (models.find((m) => [m.value, m.label].some((v) => plain(v) === plain(said))) ?? models.find((m) => plain(m.label).includes(plain(said))))?.value ?? said;
}

/** The same for the usage table; where the program names no model, the one it was asked for counts. */
export const agentTokens = (agent: AgentId, model: string | null, { models, ...tokens }: RunUsage) => ({ ...tokens, agent, models: models ?? { [model ?? agent]: { ...tokens, costUsd: 0 } } });
