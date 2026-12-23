import { useState } from "react";
import { AGENT_NAMES, type AgentId, type MemoryScope } from "@forge/protocol";
import { AgentMark, leadingAgents } from "@/lib/agents";
import { useSettings } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { MemoryEditor } from "./MemoryEditor";
import { t } from "@/i18n";

/** The other programs read one file per place, AGENTS.md. */
const OTHER_SCOPES: readonly MemoryScope[] = ["project", "global"];

/**
 * The rules files of whoever can lead a session: CLAUDE.md for Claude Code, AGENTS.md for the others. With
 * Claude Code alone there is nothing to choose.
 */
export function RulesEditor({ projectId, scopes }: { projectId?: string; scopes: MemoryScope[] }) {
  const agents = leadingAgents(useSettings().data);
  const [picked, setPicked] = useState<AgentId>("claude");
  const agent = agents.includes(picked) ? picked : "claude";
  const m = t.settings.memory;
  return (
    <div className="flex flex-col gap-4">
      {agents.length > 1 && (
        <div role="tablist" aria-label={m.whose} className="flex w-fit gap-1 rounded-lg bg-surface-2 p-1">
          {agents.map((a) => (
            <button
              key={a}
              type="button"
              role="tab"
              aria-selected={a === agent}
              onClick={() => setPicked(a)}
              className={cn(
                "flex h-7 items-center gap-1.5 rounded-md px-3 text-small font-medium transition-[color,background-color,box-shadow] duration-120",
                a === agent ? "bg-surface text-fg shadow-xs" : "text-muted hover:text-fg",
              )}
            >
              <AgentMark agent={a} size={14} /> {AGENT_NAMES[a]}
            </button>
          ))}
        </div>
      )}
      {agent !== "claude" && <p className="text-small text-muted">{m.others[agent]}</p>}
      <MemoryEditor key={agent} agent={agent} projectId={projectId} scopes={agent === "claude" ? scopes : OTHER_SCOPES.filter((s) => scopes.includes(s))} />
    </div>
  );
}
