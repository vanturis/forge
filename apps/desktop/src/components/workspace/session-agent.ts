import { AGENT_NAMES, type AgentId, type Session, type Settings } from "@forge/protocol";
import { agentOf, leadingAgents } from "@/lib/agents";
import { call, keys, queryClient } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { isBusy } from "@/lib/working";
import { toast } from "@/stores/toast";
import { t } from "@/i18n";

type SwitchableSession = Pick<Session, "id" | "agent" | "archived" | "status" | "background">;

/** Another program goes on with the session; it reads the chat so far with the next message. Shows at once, and goes back if it cannot. */
export async function switchAgent(sessionId: string, agent: AgentId, model: string | null) {
  const key = keys.session(sessionId);
  const before = queryClient.getQueryData<Session>(key);
  if (before) queryClient.setQueryData<Session>(key, { ...before, agent: agent === "claude" ? undefined : agent, model, effort: null, fastMode: undefined, context: null });
  try {
    queryClient.setQueryData(key, await call("sessions.setAgent", { sessionId, agent, model }));
  } catch (e) {
    if (before) queryClient.setQueryData(key, before);
    toast.error(t.chat.send.agentNotChanged(AGENT_NAMES[agent]), errorMessage(e));
  }
}

/** Who else could go on with the session: nobody while it works; the sidecar refuses it too. */
export function otherAgents(s: SwitchableSession, settings: Settings | undefined): AgentId[] {
  if (s.archived || isBusy(s.status) || s.background.length) return [];
  return leadingAgents(settings).filter((a) => a !== agentOf(s));
}
