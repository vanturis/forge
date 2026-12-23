import { AGENT_NAMES, type AgentId } from "@forge/protocol";
import { AgentMark } from "@/lib/agents";
import { cn } from "@/lib/utils";

/** Switches between the programs FORGE works with, each with its mark. */
export function AgentTabs({ agents, value, onChange, label }: { agents: readonly AgentId[]; value: AgentId; onChange: (agent: AgentId) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex w-fit gap-1 rounded-lg bg-surface-2 p-1">
      {agents.map((a) => (
        <button
          key={a}
          type="button"
          role="tab"
          aria-selected={a === value}
          onClick={() => onChange(a)}
          className={cn(
            "flex h-7 items-center gap-1.5 rounded-md px-3 text-small font-medium transition-[color,background-color,box-shadow] duration-120",
            a === value ? "bg-surface text-fg shadow-xs" : "text-muted hover:text-fg",
          )}
        >
          <AgentMark agent={a} size={14} /> {AGENT_NAMES[a]}
        </button>
      ))}
    </div>
  );
}
