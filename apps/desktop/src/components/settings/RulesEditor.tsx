import { useState } from "react";
import type { AgentId, MemoryScope } from "@forge/protocol";
import { leadingAgents } from "@/lib/agents";
import { useSettings } from "@/lib/queries";
import { AgentTabs } from "./AgentTabs";
import { MemoryEditor } from "./MemoryEditor";
import { t } from "@/i18n";

/** The other programs read one file per place, AGENTS.md. */
const OTHER_SCOPES: readonly MemoryScope[] = ["project", "global"];

/**
 * The rules files of whoever can lead a session: CLAUDE.md for Claude Code, AGENTS.md for the others. With
 * only one switched on there is nothing to choose.
 */
export function RulesEditor({ projectId, scopes }: { projectId?: string; scopes: MemoryScope[] }) {
  const agents = leadingAgents(useSettings().data);
  const [picked, setPicked] = useState<AgentId>("claude");
  const agent = agents.includes(picked) ? picked : agents[0]!;
  const m = t.settings.memory;
  return (
    <div className="flex flex-col gap-4">
      {agents.length > 1 && <AgentTabs agents={agents} value={agent} onChange={setPicked} label={m.whose} />}
      {agent !== "claude" && <p className="text-small text-muted">{m.others[agent]}</p>}
      <MemoryEditor key={agent} agent={agent} projectId={projectId} scopes={agent === "claude" ? scopes : OTHER_SCOPES.filter((s) => scopes.includes(s))} />
    </div>
  );
}
