import { z } from "zod";
import { UsageWindow } from "./usage-window.js";

/**
 * Other AI providers Claude can hand work to (tools ask_provider, delegate_task, generate_image). Each
 * runs through its own official command-line tool with the user's own sign-in; FORGE never reads the
 * credentials. Everything a further one needs: .forge/knowledge/neuen-ki-anbieter-anbinden-*.md
 */
export const PROVIDER_IDS = ["antigravity", "codex"] as const;
export const ProviderId = z.enum(PROVIDER_IDS);
export type ProviderId = z.infer<typeof ProviderId>;

export const PROVIDER_NAMES: Record<ProviderId, string> = { antigravity: "Antigravity", codex: "Codex" };
export const PROVIDER_VENDORS: Record<ProviderId, string> = { antigravity: "Google", codex: "OpenAI" };

/** Who leads a session: Claude Code, or another provider's program. */
export const AGENT_IDS = ["claude", ...PROVIDER_IDS] as const;
export const AgentId = z.enum(AGENT_IDS);
export type AgentId = z.infer<typeof AgentId>;
export const AGENT_NAMES: Record<AgentId, string> = { claude: "Claude Code", ...PROVIDER_NAMES };
export const AGENT_VENDORS: Record<AgentId, string> = { claude: "Anthropic", ...PROVIDER_VENDORS };

/** The provider that leads a session; null for Claude Code. */
export const providerOf = (agent: AgentId | null | undefined): ProviderId | null => (agent && agent !== "claude" ? agent : null);

/** A model with the reasoning efforts it knows, in the words of its vendor ("ultra"); none: it has no choice. */
export const ProviderModel = z.object({ value: z.string(), label: z.string(), efforts: z.array(z.string()), defaultEffort: z.string().nullable(), /** it has a faster tier for more usage */ fast: z.boolean().optional() });
export type ProviderModel = z.infer<typeof ProviderModel>;

/**
 * What a program can do, in one place: interface, sidecar and phone ask here instead of for a provider's name.
 * Every field has to be answered for a new provider (nothing is assumed), and `pnpm providers:check` says when
 * an update of a program may have changed an answer. test/agent-features.test.ts holds the drivers to it.
 */
export interface AgentFeatures {
  /** takes a message into a running turn; without it FORGE refuses the message until the turn is over */
  messagesWhileWorking: boolean;
  /** faster answers for more usage */
  fastMode: boolean;
  /** the effort of the helpers it starts by itself can be set */
  subagentEffort: boolean;
  /** commands that outlive their turn can be listed, read and stopped */
  backgroundCommands: boolean;
  /** branches a conversation at a message by itself; else FORGE hands the history over as text */
  forkAtMessage: boolean;
  /** renames and archives conversations in its own list */
  conversationTitles: boolean;
  /** signs in to MCP servers from outside its own interface */
  mcpLogin: boolean;
  /** where plugins come from: marketplaces listed whole, one searched on demand, or only a source given by name */
  plugins: "marketplaces" | "search" | "source";
  /** how the phone finds a session with Remote Control: a link of its own, or by pairing the whole computer */
  remote: { app: string; by: "link" | "pairing" };
}

export const AGENT_FEATURES: Record<AgentId, AgentFeatures> = {
  claude: { messagesWhileWorking: true, fastMode: true, subagentEffort: true, backgroundCommands: true, forkAtMessage: true, conversationTitles: true, mcpLogin: true, plugins: "marketplaces", remote: { app: "Claude", by: "link" } },
  codex: { messagesWhileWorking: true, fastMode: true, subagentEffort: true, backgroundCommands: true, forkAtMessage: true, conversationTitles: true, mcpLogin: true, plugins: "search", remote: { app: "ChatGPT", by: "pairing" } },
  // Messages into a running turn: measured with 1.6.4.
  antigravity: { messagesWhileWorking: true, fastMode: false, subagentEffort: false, backgroundCommands: false, forkAtMessage: false, conversationTitles: false, mcpLogin: false, plugins: "source", remote: { app: "Antigravity", by: "link" } },
};
/** The features of whoever leads; a session without an entry is led by Claude Code. */
export const featuresOf = (agent: AgentId | null | undefined): AgentFeatures => AGENT_FEATURES[agent ?? "claude"];

export const takesMessagesWhileWorking = (agent: AgentId | null | undefined): boolean => featuresOf(agent).messagesWhileWorking;
export const hasFastMode = (agent: AgentId | null | undefined): boolean => featuresOf(agent).fastMode;
/** The app in which Remote Control shows a session. */
export const REMOTE_APPS = Object.fromEntries(AGENT_IDS.map((id) => [id, AGENT_FEATURES[id].remote.app])) as Record<AgentId, string>;

/** A level in the words of the vendor. Letters only: it ends up in the program's configuration. */
const EffortName = z.string().regex(/^[a-z]{1,30}$/);
/** Programs that let the effort of their helpers be set. */
export const SUBAGENT_EFFORT_PROVIDERS: readonly ProviderId[] = PROVIDER_IDS.filter((id) => AGENT_FEATURES[id].subagentEffort);

export const ProviderSettings = z.object({
  /** off until the user switches it on: project content goes to the vendor */
  enabled: z.boolean(),
  /** the command-line tool; null finds it where its installer puts it, or on PATH */
  path: z.string().max(4096).nullable(),
  /** null leaves the choice to the tool */
  model: z.string().max(100).nullable(),
  /** reasoning effort; null leaves it to the model */
  effort: EffortName.nullable().optional(),
  /** the same for the helpers it starts by itself; only where its program has a setting for it */
  subagentEffort: EffortName.nullable().optional(),
});
export type ProviderSettings = z.infer<typeof ProviderSettings>;

export const ProvidersSettings = z.object({ antigravity: ProviderSettings, codex: ProviderSettings });
export type ProvidersSettings = z.infer<typeof ProvidersSettings>;

/** The settings that say who works in FORGE. */
export interface AgentSwitches {
  /** missing counts as on: settings of a FORGE from before the switch */
  claudeEnabled?: boolean;
  defaultAgent?: AgentId;
  providers?: Partial<Record<ProviderId, Pick<ProviderSettings, "enabled">>>;
}

/** Whoever is switched on, Claude Code like the others. Never empty: FORGE keeps the last one on (settings.update, providers.configure). */
export function enabledAgents(s: AgentSwitches | undefined): AgentId[] {
  const on = AGENT_IDS.filter((id) => (id === "claude" ? s?.claudeEnabled !== false : s?.providers?.[id]?.enabled === true));
  return on.length ? on : ["claude"];
}

/** Who leads a new session: the one chosen, as long as it is switched on. */
export function leadAgent(s: AgentSwitches | undefined): AgentId {
  const on = enabledAgents(s);
  const wanted = s?.defaultAgent ?? "claude";
  return on.includes(wanted) ? wanted : on[0]!;
}

/** What a project sets for the sessions of a provider; null: as set for all projects. */
export const ProjectProviderChoice = z.object({ model: z.string().max(100).nullable(), effort: EffortName.nullable() });
export type ProjectProviderChoice = z.infer<typeof ProjectProviderChoice>;
export const ProjectProviders = z.partialRecord(ProviderId, ProjectProviderChoice);
export type ProjectProviders = z.infer<typeof ProjectProviders>;

/**
 * Model and effort with which new sessions of a provider start in a project. The effort set for all projects
 * was chosen for the model set there: a model of the project's own starts with its own default level.
 */
export function providerDefaults(id: ProviderId, project: { providerModels?: ProjectProviders }, settings: ProvidersSettings): ProjectProviderChoice {
  const own = project.providerModels?.[id];
  return { model: own?.model ?? settings[id].model, effort: own?.effort ?? (own?.model ? null : (settings[id].effort ?? null)) };
}

export const ProviderSetup = z.object({
  task: z.enum(["install", "login"]).nullable(),
  phase: z.enum(["idle", "running", "done", "error", "cancelled"]),
  /** sign-in page, for when the browser did not open by itself */
  url: z.string().nullable(),
  log: z.array(z.string()),
  message: z.string().nullable(),
});
export type ProviderSetup = z.infer<typeof ProviderSetup>;

export const ProviderState = z.object({
  id: ProviderId,
  enabled: z.boolean(),
  /** the tool that would run; null when it is not installed */
  path: z.string().nullable(),
  version: z.string().nullable(),
  /** null: not installed, or the tool did not answer */
  loggedIn: z.boolean().nullable(),
  /** signed in with an API key instead of the vendor's account */
  apiKey: z.boolean().optional(),
  model: z.string().nullable(),
  effort: z.string().nullable(),
  subagentEffort: z.string().nullable(),
  models: z.array(ProviderModel),
  setup: ProviderSetup,
});
export type ProviderState = z.infer<typeof ProviderState>;

/** The user's plan at a provider and what of it is used, as its own tool reports it. */
export const ProviderUsage = z.object({
  provider: ProviderId,
  /** plan as the vendor calls it ("Plus"); null when the tool does not say */
  plan: z.string().nullable(),
  /** the account signed in */
  account: z.string().nullable(),
  windows: z.array(UsageWindow),
  fetchedAt: z.string(),
  error: z.string().nullable(),
});
export type ProviderUsage = z.infer<typeof ProviderUsage>;

/** What a step of a run did; the interface words it. retry: the vendor's service refused (overload) and the tool tries again; say: what the provider writes on the way to its answer. */
export const ProviderStepKind = z.enum(["read", "edit", "command", "web", "image", "agent", "tool", "retry", "say"]);
export type ProviderStepKind = z.infer<typeof ProviderStepKind>;

export const ProviderStep = z.object({ kind: ProviderStepKind, detail: z.string(), failed: z.boolean() });
export type ProviderStep = z.infer<typeof ProviderStep>;

export const ProviderFile = z.object({ path: z.string(), additions: z.number().int().nullable(), deletions: z.number().int().nullable() });
export type ProviderFile = z.infer<typeof ProviderFile>;

export const GeneratedImage = z.object({
  id: z.string(),
  provider: ProviderId,
  projectId: z.string().nullable(),
  prompt: z.string(),
  mediaType: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  bytes: z.number().int(),
  createdAt: z.string(),
  /** where it was saved in a project (absolute path); null while it is only in FORGE's data folder */
  savedAs: z.string().nullable(),
});
export type GeneratedImage = z.infer<typeof GeneratedImage>;

/** A provider the user named in a message, with the model as the user reads it. */
export interface ProviderMessageRef {
  provider: AgentId;
  model: string | null;
  label: string | null;
}

export const ProviderRunKind = z.enum(["ask", "task", "image"]);
export type ProviderRunKind = z.infer<typeof ProviderRunKind>;

/** One job a provider got, from whoever leads the session (sessionId, toolUseId) or from the image dialog. Claude Code takes jobs too, when another one leads. */
export const ProviderRun = z.object({
  id: z.string(),
  provider: AgentId,
  /** ask: read only; task: may change files in the session's folder */
  kind: ProviderRunKind,
  sessionId: z.string().nullable(),
  toolUseId: z.string().nullable(),
  projectId: z.string().nullable(),
  prompt: z.string(),
  model: z.string().nullable(),
  status: z.enum(["running", "done", "failed", "stopped"]),
  /** the last steps; stepCount counts all */
  steps: z.array(ProviderStep),
  stepCount: z.number().int(),
  answer: z.string(),
  error: z.string().nullable(),
  /** files changed, relative to the session's folder with forward slashes; without git nobody counts the lines */
  files: z.array(ProviderFile),
  /** changed by another job at the same time too, so the lines may be from either */
  shared: z.array(z.string()).optional(),
  /** what the provider wanted to do and was not allowed to */
  denied: z.array(z.string()),
  images: z.array(GeneratedImage),
  /** the folder before and after as git trees, for the diffs; null without git */
  snapshot: z.object({ cwd: z.string(), from: z.string(), to: z.string() }).nullable(),
  /** the provider's own conversation, to continue it */
  threadId: z.string().nullable(),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
});
export type ProviderRun = z.infer<typeof ProviderRun>;

export const IMAGE_ASPECTS = ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"] as const;
export const ImageAspect = z.enum(IMAGE_ASPECTS);
export type ImageAspect = z.infer<typeof ImageAspect>;

export const MAX_IMAGE_PROMPT = 4000;
export const MAX_IMAGE_REFERENCES = 4;
export const IMAGE_FILE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"] as const;

/** A picture the new one builds on: one made before, a file of a project, or an upload (attachments.upload). */
export const ImageReference = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("image"), imageId: z.string().regex(/^[a-z0-9-]{1,64}$/) }),
  z.object({ kind: z.literal("file"), projectId: z.string().min(1).max(100), path: z.string().min(1).max(4096) }),
  z.object({ kind: z.literal("upload"), path: z.string().min(1).max(4096) }),
]);
export type ImageReference = z.infer<typeof ImageReference>;
