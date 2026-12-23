import { useState } from "react";
import { PROVIDER_IDS, type AgentId, type ProviderId, type Session } from "@forge/protocol";
import { asModelInfo, leadingAgents, useAgentModels } from "@/lib/agents";
import { EFFORT_LEVELS, findModel, modelChoices, modelLabel, type ModelOption } from "@/lib/models";
import { useRuntimeInfo, useSettings } from "@/lib/queries";
import type { useComposerOptions } from "./useSendMessage";
import { t } from "@/i18n";

/** Select value for "no own choice". */
export const DEFAULT_MODEL = "__default";

export interface OtherAgent {
  agent: AgentId;
  models: ModelOption[] | null;
}

/** What the model menu shows: the models of whoever leads, their efforts, and for a new session everyone else who could lead it. */
export function useModelChoice(session: Session | null, options: ReturnType<typeof useComposerOptions>, fixed: boolean) {
  const { agent } = options;
  const settings = useSettings().data;
  const runtime = useRuntimeInfo().data?.models ?? [];
  /** the menu was opened once: only then the lists of the other providers are needed */
  const [opened, setOpened] = useState(false);
  const agents = session || fixed ? [agent] : leadingAgents(settings);
  // One query per provider, in a fixed order.
  const lists = {} as Record<ProviderId, ReturnType<typeof useAgentModels>["data"]>;
  // eslint-disable-next-line react-hooks/rules-of-hooks -- PROVIDER_IDS is a constant
  for (const id of PROVIDER_IDS) lists[id] = useAgentModels(id, id === agent || (opened && agents.includes(id))).data;

  const listOf = (a: AgentId) => (a === "claude" ? runtime.map((m) => ({ ...m, efforts: m.supportedEffortLevels?.length ? [...m.supportedEffortLevels] : [...EFFORT_LEVELS] })) : (lists[a] ?? []).map(asModelInfo));
  const choices = (a: AgentId): ModelOption[] => (a === "claude" ? modelChoices(runtime) : listOf(a).map((m) => ({ value: m.value, label: m.displayName })));

  const models = listOf(agent);
  const info = findModel(options.model, models);
  // A running session reports the resolved ID ("claude-opus-5-5"); select the listed entry ("Opus 5.5") instead.
  const value = options.model ? (info && info.value !== "default" ? info.value : options.model) : DEFAULT_MODEL;
  const list: ModelOption[] = [...(session && options.model ? [] : [{ value: DEFAULT_MODEL, label: t.chat.composer.defaultModel }]), ...choices(agent)];
  const nameOf = (model: string) => (agent === "claude" ? modelLabel(model, runtime) : (info?.displayName ?? model));
  if (options.model && !list.some((o) => o.value === value)) list.unshift({ value, label: nameOf(value), description: "" });
  // Without a choice of its own the session runs on what Claude Code takes: its name says more than "default".
  const behindDefault = !options.model && info && "resolvedModel" in info && info.resolvedModel ? findModel(info.resolvedModel, runtime) : undefined;

  return {
    agent,
    label: options.model ? nameOf(options.model) : (behindDefault?.displayName ?? t.chat.composer.defaultModel),
    models: list,
    model: value,
    // Unknown models of Claude keep the picker; listed ones only when Claude Code reports effort support.
    efforts: info ? (info.supportsEffort === true ? info.efforts : null) : agent === "claude" ? [...EFFORT_LEVELS] : null,
    supportsFast: agent === "claude" && !!info && "supportsFastMode" in info && info.supportsFastMode === true,
    others: agents.filter((a) => a !== agent).map((a): OtherAgent => ({ agent: a, models: a !== "claude" && !lists[a] ? null : choices(a) })),
    onOpen: () => setOpened(true),
  };
}
