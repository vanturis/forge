import { useState } from "react";
import { ChevronDown, SlidersHorizontal, Zap } from "lucide-react";
import { AGENT_NAMES, type AgentId, type Session } from "@forge/protocol";
import { AgentMark } from "@/lib/agents";
import type { ModelOption } from "@/lib/models";
import { cn } from "@/lib/utils";
import { DropdownMenu, type MenuItem } from "@/components/ui/dropdown";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { fastModeHeld } from "./fast-mode";
import { DEFAULT_MODEL as DEFAULT, type OtherAgent } from "./useModelChoice";
import { t } from "@/i18n";

/**
 * Who answers and how: the program that leads, model, effort and Fast Mode behind one button of the composer, which names the
 * choice ("Opus 5.6 · high"). Switching Fast Mode on costs money beyond the plan (usage credits), so
 * that asks first; switching it off does not.
 */
export function ModelMenu({
  agent,
  others,
  onAgent,
  onOpen,
  label,
  models,
  model,
  onModel,
  effortLevels,
  effort,
  onEffort,
  disabled,
  fastSession,
  onFast,
}: {
  agent: AgentId;
  /** who else could lead this session */
  others: OtherAgent[];
  onAgent: (agent: AgentId, model: string | null) => void;
  onOpen: () => void;
  /** name of the model in use, also when none was picked */
  label: string;
  models: ModelOption[];
  /** value of the chosen option */
  model: string;
  onModel: (value: string | null) => void;
  /** null: the model knows no effort */
  effortLevels: readonly string[] | null;
  effort: string | null;
  onEffort: (effort: string | null) => void;
  /** program, model and effort stay as they are while Claude works */
  disabled: boolean;
  /** the session when its model has Fast Mode, else null */
  fastSession: Session | null;
  onFast: (on: boolean) => Promise<void>;
}) {
  const c = t.chat.composer;
  const [asking, setAsking] = useState(false);
  const fast = fastSession?.fastMode === true;
  const held = fastSession ? fastModeHeld(fastSession) : null;
  const cooldown = fast && fastSession?.fast?.state === "cooldown";
  const modelItem = (o: ModelOption): MenuItem => ({ label: o.label, checked: o.value === model, disabled, onSelect: () => onModel(o.value === DEFAULT ? null : o.value) });
  const older = models.filter((o) => o.section);
  const chosenOlder = older.find((o) => o.value === model);
  const text = effortLevels && effort ? `${label} · ${effort}` : label;
  // Codex has its faster tier inside the plan, Claude Code bills it on top.
  const words = agent === "claude" ? { on: c.fastOn, cost: c.fastCost, confirm: c.fastConfirmText } : c.fastInPlan;
  const tip = !fast ? null : cooldown ? c.fastCooldown : held ? c.fastHeld(held) : words.on;
  return (
    <>
      <DropdownMenu
        onOpen={onOpen}
        trigger={
          <button
            type="button"
            aria-label={`${c.modelAndEffort}: ${agent === "claude" ? "" : `${AGENT_NAMES[agent]}, `}${text}`}
            title={tip ? `${c.modelAndEffort}\n${tip}` : c.modelAndEffort}
            className="flex h-8 min-w-0 shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface-2 px-2.5 text-small text-fg shadow-xs transition-[border-color] duration-120 hover:border-border-strong focus:outline-none focus-visible:border-accent"
          >
            {fast ? (
              <Zap className={cn("h-3.5 w-3.5 shrink-0", held && !cooldown ? "text-warning" : "text-accent", !held && "fill-current")} />
            ) : agent !== "claude" || others.length ? (
              <AgentMark agent={agent} size={14} />
            ) : (
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-muted @2xl/composer:hidden" />
            )}
            <span className="hidden max-w-52 truncate @2xl/composer:inline">{text}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
          </button>
        }
        items={[
          ...(others.length
            ? [
                { heading: c.leads },
                { label: AGENT_NAMES[agent], icon: <AgentMark agent={agent} size={16} />, checked: true, onSelect: () => {} },
                ...others.map((o) => ({
                  label: AGENT_NAMES[o.agent],
                  icon: <AgentMark agent={o.agent} size={16} />,
                  items: [
                    { label: c.defaultModel, disabled, onSelect: () => onAgent(o.agent, null) },
                    ...(o.models ? o.models.map((m) => ({ label: m.label, disabled, onSelect: () => onAgent(o.agent, m.value) })) : [{ label: c.loadingModels, disabled: true, onSelect: () => {} }]),
                  ],
                })),
              ]
            : []),
          { heading: c.model },
          ...models.filter((o) => !o.section).map(modelItem),
          ...(older.length ? [{ label: t.ui.olderModels, hint: chosenOlder?.label, items: older.map(modelItem) }] : []),
          ...(effortLevels
            ? [
                {
                  label: c.effort,
                  hint: effort ?? c.effortDefault,
                  items: [
                    { label: c.effortDefault, checked: effort === null, disabled, onSelect: () => onEffort(null) },
                    ...effortLevels.map((l) => ({ label: l, checked: l === effort, disabled, onSelect: () => onEffort(l) })),
                  ],
                },
              ]
            : []),
          ...(fastSession
            ? [
                { heading: c.speed },
                { label: c.fast, checked: fast, hint: fast ? undefined : words.cost, icon: <Zap className="h-3.5 w-3.5" />, onSelect: () => (fast ? void onFast(false) : setAsking(true)) },
              ]
            : []),
        ]}
      />
      <ConfirmDialog open={asking} onOpenChange={setAsking} title={c.fastConfirmTitle} description={words.confirm} confirmLabel={c.fastConfirm} onConfirm={() => onFast(true)} />
    </>
  );
}
