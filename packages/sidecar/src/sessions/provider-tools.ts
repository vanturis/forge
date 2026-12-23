import path from "node:path";
import { AGENT_IDS, AGENT_NAMES, type AgentId, findProviderMentions, IMAGE_ASPECTS, ImageAspect, MAX_IMAGE_PROMPT, MAX_IMAGE_REFERENCES, PROVIDER_IDS, providerChoices, providersHinted, type ProviderId, type ProviderMessageRef, type ProviderRun, type ProviderRunKind, type TextSpan } from "@forge/protocol";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import type { SessionTool, ToolCallInfo, ToolOutput } from "../claude/runtime.js";
import type { SessionRecord } from "../persistence/db.js";
import { isSensitivePath } from "../policy/guard.js";
import { NO_NETWORK_TAG, PROJECT_FILES_ONLY_TAG } from "../policy/profiles.js";
import { resolveImageTarget } from "../providers/image-target.js";
import type { ProviderRuns } from "../providers/provider-runs.js";
import type { ProviderService } from "../providers/provider-service.js";
import { tr } from "../i18n/index.js";

export interface ProviderToolDeps {
  service: ProviderService;
  runs: ProviderRuns;
}

type ToolSession = Pick<SessionRecord, "id" | "projectId" | "cwd" | "agent">;

/** Tags FORGE cannot enforce inside another provider's program. */
export const PROVIDER_BLOCKING_TAGS = [NO_NETWORK_TAG, PROJECT_FILES_ONLY_TAG];

/** Claude's API takes no larger image; Claude then only gets the path. */
const MAX_SHOWN_BYTES = 3_700_000;

const modelOf = (a: Record<string, unknown>) => (typeof a.model === "string" && a.model.trim() ? a.model.trim() : null);

const names = (ids: readonly AgentId[]) => ids.map((id) => AGENT_NAMES[id]).join(", ");

/**
 * ask_provider, delegate_task and generate_image. Reading and writing are two tools, so the profile's
 * approvals work as for every other tool: reading runs unasked, writing asks where Claude would have to.
 */
export function providerTools(rec: ToolSession, tags: () => readonly string[], planning: () => boolean, d: ProviderToolDeps): { tools: SessionTool[]; context: string } | null {
  const lead = rec.agent ?? "claude";
  // Text and code go to whoever does not lead; images only come from the providers, also the leading one.
  const helpers = () => d.service.helpers(lead);
  const offered = helpers();
  const painters = d.service.offered();
  if (!(offered.length || painters.length) || tags().some((t) => PROVIDER_BLOCKING_TAGS.includes(t))) return null;
  const m = tr().core.providers;

  const choose = <T extends AgentId>(raw: unknown, from: () => T[]): T => {
    // Both can change while the session runs: a tag set later counts from the next call on.
    const blocking = tags().find((t) => PROVIDER_BLOCKING_TAGS.includes(t));
    if (blocking) throw new Error(m.blockedByTag(blocking));
    const now = from();
    if (!now.length) throw new Error(m.noneOffered);
    const wanted = AGENT_IDS.find((id) => id === raw);
    const hit = now.find((id) => id === wanted);
    if (wanted && !hit) throw new Error(m.notOffered(AGENT_NAMES[wanted], names(now)));
    return hit ?? now[0]!;
  };

  // Claude Code lets parallel tools through in plan mode without asking (SessionTool.parallel).
  const refuseWhilePlanning = () => {
    if (planning()) throw new Error(m.planMode);
  };

  const failed = (run: ProviderRun): string | null => {
    const name = AGENT_NAMES[run.provider];
    return run.status === "stopped" ? m.stoppedRun(name) : run.status === "failed" ? `${name}: ${run.error ?? ""}` : null;
  };

  const job = async (kind: Exclude<ProviderRunKind, "image">, a: Record<string, unknown>, call: ToolCallInfo | undefined): Promise<string> => {
    const provider = choose(a.provider, helpers);
    if (kind === "task") refuseWhilePlanning();
    const task = String(a.task);
    const threadId = a.continue === true ? await d.runs.lastThread(rec.id, provider) : null;
    const { done } = await d.runs.start({
      provider,
      kind,
      prompt: kind === "ask" ? m.askPrompt(task, AGENT_NAMES[lead]) : m.taskPrompt(task, AGENT_NAMES[lead]),
      shownPrompt: task,
      cwd: rec.cwd,
      sessionId: rec.id,
      toolUseId: call?.toolUseId,
      projectId: rec.projectId,
      model: modelOf(a),
      threadId,
      signal: call?.signal,
    });
    const run = await done;
    const name = AGENT_NAMES[provider];
    const files = kind === "task" ? (run.files.length ? m.filesChanged(run.files.map((f) => (f.additions === null ? f.path : `${f.path} (+${f.additions} -${f.deletions ?? 0})`)).join(", ")) : m.noFilesChanged) : "";
    const shared = run.shared?.length ? m.filesShared(run.shared.join(", ")) : "";
    const denied = run.denied.length ? m.refused(run.denied.join("; ")) : "";
    const problem = failed(run);
    // A job that broke off may have changed files already; Claude has to know.
    if (problem) throw new Error([problem, files, shared, denied].filter(Boolean).join("\n"));
    return [kind === "ask" ? m.answered(name) : m.finished(name), files, shared, denied, "", m.answerData(name), run.answer || m.noAnswer].filter((l, i) => l || i === 4).join("\n");
  };

  const common = {
    // Only who can be asked, so nobody hands work to themselves.
    provider: z.enum(AGENT_IDS.filter((id) => id !== lead) as [AgentId, ...AgentId[]]).optional().describe(m.provider),
    task: z.string().min(10).max(50_000).describe(m.task),
    model: z.string().max(100).optional().describe(m.model),
    continue: z.boolean().optional().describe(m.continue),
  };

  const ask: SessionTool = { name: "ask_provider", description: m.askDescription(names(offered)), shape: common, autoAllow: true, parallel: true, run: (a, call) => job("ask", a, call) };
  const delegate: SessionTool = { name: "delegate_task", description: m.taskDescription(names(offered)), shape: common, autoAllow: false, parallel: true, run: (a, call) => job("task", a, call) };

  const image: SessionTool = {
    name: "generate_image",
    description: m.imageDescription(names(painters)),
    shape: {
      prompt: z.string().min(3).max(MAX_IMAGE_PROMPT).describe(m.imagePromptField),
      aspect: z.enum(IMAGE_ASPECTS).optional().describe(m.aspect),
      references: z.array(z.string().min(1).max(4096)).max(MAX_IMAGE_REFERENCES).optional().describe(m.references),
      save_to: z.string().min(1).max(1024).optional().describe(m.saveTo),
      overwrite: z.boolean().optional().describe(m.overwrite),
      provider: z.enum(PROVIDER_IDS).optional().describe(m.provider),
      model: common.model,
    },
    autoAllow: false,
    parallel: true,
    run: async (a, call): Promise<ToolOutput> => {
      const provider = choose(a.provider, () => d.service.offered());
      refuseWhilePlanning();
      const prompt = String(a.prompt);
      const saveTo = typeof a.save_to === "string" ? a.save_to : null;
      const overwrite = a.overwrite === true;
      // Checked before the image costs anything; a taken name only shows once the type is known.
      if (saveTo) resolveImageTarget(rec.cwd, saveTo, "image/png", true);
      const references = (Array.isArray(a.references) ? a.references : []).map((r) => path.resolve(rec.cwd, String(r)));
      const secret = references.find((r) => isSensitivePath(r));
      if (secret) throw new Error(m.imageUnreadable(path.basename(secret)));
      const { done } = await d.runs.start({
        ...imageRequest(provider, prompt, ImageAspect.safeParse(a.aspect).data ?? null, references),
        model: modelOf(a),
        sessionId: rec.id,
        toolUseId: call?.toolUseId,
        projectId: rec.projectId,
        signal: call?.signal,
      });
      const run = await done;
      const problem = failed(run);
      if (problem) throw new Error(problem);
      const made = run.images.at(-1)!;
      const file = await d.runs.imageFile(made.id);
      let where = m.imageKept(file);
      if (saveTo) {
        try {
          const target = resolveImageTarget(rec.cwd, saveTo, made.mediaType, overwrite);
          await d.runs.saveImage(made.id, target);
          where = m.imageSaved(path.relative(rec.cwd, target).split(path.sep).join("/"));
        } catch (e) {
          // The image is there and counted: Claude can put it elsewhere instead of making another one.
          where = m.imageNotSaved(e instanceof Error ? e.message : String(e), file);
        }
      }
      return {
        text: `${m.imageMade(AGENT_NAMES[provider], `${made.width}x${made.height} ${made.mediaType.replace("image/", "").toUpperCase()}`)}\n${where}`,
        images: made.bytes <= MAX_SHOWN_BYTES ? [{ data: (await readFile(file)).toString("base64"), mimeType: made.mediaType }] : [],
      };
    },
  };

  return { tools: [...(offered.length ? [ask, delegate] : []), ...(painters.length ? [image] : [])], context: m.intro(names(offered.length ? offered : painters)) };
}

/** The part of an image job that is the same for Claude and for the dialog. */
export function imageRequest(provider: ProviderId, prompt: string, aspect: string | null, references: string[]) {
  const shown = references.map((r, i) => `reference-${i + 1}${path.extname(r).toLowerCase()}`);
  return { provider, kind: "image" as const, prompt: tr().core.providers.imagePrompt(prompt, aspect, shown), shownPrompt: prompt, references };
}

/**
 * What Claude reads before a message that names other providers: that the work is theirs, and with which
 * model. `choices` also goes into the timeline, so the message shows who was picked.
 */
export async function providerNote(text: string, service: Pick<ProviderService, "helpers" | "modelsOf">, tags: readonly string[], lead: AgentId = "claude", plain: readonly TextSpan[] = []): Promise<{ note: string; choices: ProviderMessageRef[] } | null> {
  if (tags.some((t) => PROVIDER_BLOCKING_TAGS.includes(t))) return null;
  const hinted = providersHinted(text);
  if (!hinted.length) return null;
  const offered = service.helpers(lead).filter((id) => hinted.includes(id));
  const catalog = await Promise.all(offered.map(async (id) => ({ id, models: await service.modelsOf(id).catch(() => []) })));
  const choices = providerChoices(findProviderMentions(text, catalog, plain)).map((c) => ({
    ...c,
    label: c.model ? (catalog.find((e) => e.id === c.provider)?.models.find((m) => m.value === c.model)?.label ?? c.model) : null,
  }));
  // Taken out by the user: said as well, the name still stands in the text and the tools are there.
  const words = plain.length ? providerChoices(findProviderMentions(text, catalog)).filter((c) => !choices.some((x) => x.provider === c.provider)) : [];
  const m = tr().core.providers;
  const only = words.length ? m.onlyWords(words.map((c) => AGENT_NAMES[c.provider]).join(", ")) : null;
  if (!choices.length) return only ? { note: only, choices } : null;
  return { note: (only ? `${only}\n\n` : "") + m.mentionNote(choices.map((c) => m.mentionLine(AGENT_NAMES[c.provider], c.provider, c.model)).join("\n")), choices };
}
