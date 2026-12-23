import { z } from "zod";

/**
 * Other AI providers Claude can hand work to (tools ask_provider, delegate_task, generate_image). Each
 * runs through its own official command-line tool with the user's own sign-in; FORGE never reads the
 * credentials.
 */
export const PROVIDER_IDS = ["antigravity", "codex"] as const;
export const ProviderId = z.enum(PROVIDER_IDS);
export type ProviderId = z.infer<typeof ProviderId>;

export const PROVIDER_NAMES: Record<ProviderId, string> = { antigravity: "Antigravity", codex: "Codex" };
export const PROVIDER_VENDORS: Record<ProviderId, string> = { antigravity: "Google", codex: "OpenAI" };

export const ProviderSettings = z.object({
  /** off until the user switches it on: project content goes to the vendor */
  enabled: z.boolean(),
  /** the command-line tool; null finds it where its installer puts it, or on PATH */
  path: z.string().max(4096).nullable(),
  /** null leaves the choice to the tool */
  model: z.string().max(100).nullable(),
});
export type ProviderSettings = z.infer<typeof ProviderSettings>;

export const ProvidersSettings = z.object({ antigravity: ProviderSettings, codex: ProviderSettings });
export type ProvidersSettings = z.infer<typeof ProvidersSettings>;

/** Choices for imagesPerDay in the settings; 0 is no limit. */
export const IMAGES_PER_DAY_CHOICES = [10, 30, 50, 100, 0] as const;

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
  model: z.string().nullable(),
  models: z.array(z.object({ value: z.string(), label: z.string() })),
  setup: ProviderSetup,
});
export type ProviderState = z.infer<typeof ProviderState>;

/** What a step of a run did; the interface words it. retry: the vendor's service refused (overload) and the tool tries again. */
export const ProviderStepKind = z.enum(["read", "edit", "command", "web", "image", "agent", "tool", "retry"]);
export type ProviderStepKind = z.infer<typeof ProviderStepKind>;

export const ProviderStep = z.object({ kind: ProviderStepKind, detail: z.string(), failed: z.boolean() });
export type ProviderStep = z.infer<typeof ProviderStep>;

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

export const ProviderRunKind = z.enum(["ask", "task", "image"]);
export type ProviderRunKind = z.infer<typeof ProviderRunKind>;

/** One job a provider got, from Claude (sessionId, toolUseId) or from the image dialog. */
export const ProviderRun = z.object({
  id: z.string(),
  provider: ProviderId,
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
  /** files changed, relative to the session's folder with forward slashes */
  files: z.array(z.string()),
  /** what the provider wanted to do and was not allowed to */
  denied: z.array(z.string()),
  images: z.array(GeneratedImage),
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
