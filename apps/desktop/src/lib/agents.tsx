import { createContext, useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { AGENT_NAMES, PROVIDER_IDS, type AgentId, type ModelInfo, type ProviderId, type ProviderModel, type Session, type Settings } from "@forge/protocol";
import { ProviderLogo } from "@/components/providers/ProviderLogo";
import { call, keys, useProviders } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const agentOf = (s: Pick<Session, "agent"> | null | undefined): AgentId => s?.agent ?? "claude";

/** Who leads the chat around it. */
export const AgentContext = createContext<AgentId>("claude");

/** The texts of the chat speak of Claude; in a session someone else leads they name that one. */
export const agentText = (text: string, agent: AgentId) => (agent === "claude" ? text : text.replace(/Claude(?: Code)?/g, AGENT_NAMES[agent]));

export function useAgentText(): (text: string) => string {
  const agent = useContext(AgentContext);
  return (text) => agentText(text, agent);
}

export function AgentMark({ agent, size = 18 }: { agent: AgentId; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <ProviderLogo id={agent} className="h-full w-full" />
    </span>
  );
}

/** The mark of who leads a session, for the front of its title: in every list, for Claude Code too. Its name is only a tooltip, so the title stays the label. */
export function SessionMark({ agent, size = 14, className }: { agent: AgentId | undefined; size?: number; className?: string }) {
  const lead = agentOf({ agent });
  return (
    <span aria-hidden data-lead={lead} title={AGENT_NAMES[lead]} className={cn("inline-flex shrink-0", className)}>
      <AgentMark agent={lead} size={size} />
    </span>
  );
}

/** Who can lead a session: Claude Code, and the providers switched on. */
export function leadingAgents(settings: Settings | undefined): AgentId[] {
  return ["claude", ...PROVIDER_IDS.filter((id) => settings?.providers?.[id]?.enabled)];
}

export function defaultAgent(settings: Settings | undefined): AgentId {
  const wanted = settings?.defaultAgent ?? "claude";
  return leadingAgents(settings).includes(wanted) ? wanted : "claude";
}

/** Another provider is switched on and signed in: FORGE works without Claude Code then. */
export function useOtherAgentReady(): boolean {
  return useProviders().data?.some((p) => p.enabled && p.loggedIn) ?? false;
}

/** Who wrote one of FORGE's short texts: "haiku" is Claude's model, "codex:gpt-x" that of another provider. */
export function writerName(model: string, labelOf: (model: string) => string): string {
  const id = PROVIDER_IDS.find((p) => model.startsWith(`${p}:`));
  if (!id) return `Claude (${labelOf(model)})`;
  const own = model.slice(id.length + 1);
  return own ? `${AGENT_NAMES[id]} (${own})` : AGENT_NAMES[id];
}

/** The models of a provider, kept for a day by the sidecar; asked for only once they are needed. */
export const useAgentModels = (id: ProviderId, enabled: boolean) => useQuery({ queryKey: keys.providerModels(id), queryFn: () => call("providers.models", { provider: id }), staleTime: 10 * 60_000, enabled });

/** The provider's model in the shape of Claude Code's, so menus and labels treat them alike. */
export const asModelInfo = (m: ProviderModel): Omit<ModelInfo, "supportedEffortLevels"> & { efforts: string[] } => ({ value: m.value, displayName: m.label, description: "", supportsEffort: m.efforts.length > 0, efforts: m.efforts, supportsFastMode: m.fast === true });
