import { useState } from "react";
import { ChevronDown, SlidersHorizontal, Zap } from "lucide-react";
import type { EffortLevel, Session } from "@forge/protocol";
import type { ModelOption } from "@/lib/models";
import { cn } from "@/lib/utils";
import { DropdownMenu, type MenuItem } from "@/components/ui/dropdown";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { fastModeHeld } from "./fast-mode";
import { t } from "@/i18n";

/** Select value for "no own choice". */
const DEFAULT = "__default";

/**
 * What answers and how: model, effort and Fast Mode behind one button of the composer, which names the
 * choice ("Opus 5.6 · high"). Switching Fast Mode on costs money beyond the plan (usage credits), so
 * that asks first; switching it off does not.
 */
export function ModelMenu({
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
  /** name of the model in use, also when none was picked */
  label: string;
  models: ModelOption[];
  /** value of the chosen option */
  model: string;
  onModel: (value: string | null) => void;
  /** null: the model knows no effort */
  effortLevels: readonly EffortLevel[] | null;
  effort: EffortLevel | null;
  onEffort: (effort: EffortLevel | null) => void;
  /** model and effort stay as they are while Claude works */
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
  const tip = !fast ? null : cooldown ? c.fastCooldown : held ? c.fastHeld(held) : c.fastOn;
  return (
    <>
      <DropdownMenu
        trigger={
          <button
            type="button"
            aria-label={`${c.modelAndEffort}: ${text}`}
            title={tip ? `${c.modelAndEffort}\n${tip}` : c.modelAndEffort}
            className="flex h-8 min-w-0 shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface-2 px-2.5 text-small text-fg shadow-xs transition-[border-color] duration-120 hover:border-border-strong focus:outline-none focus-visible:border-accent"
          >
            {fast ? (
              <Zap className={cn("h-3.5 w-3.5 shrink-0", held && !cooldown ? "text-warning" : "text-accent", !held && "fill-current")} />
            ) : (
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-muted @2xl/composer:hidden" />
            )}
            <span className="hidden max-w-52 truncate @2xl/composer:inline">{text}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
          </button>
        }
        items={[
          { heading: c.model },
          ...models.filter((o) => !o.section).map(modelItem),
          ...(older.length ? [{ label: t.ui.olderModels, hint: chosenOlder?.label, items: older.map(modelItem) }] : []),
          ...(effortLevels
            ? [
                { heading: c.effort },
                { label: c.effortDefault, checked: effort === null, disabled, onSelect: () => onEffort(null) },
                ...effortLevels.map((l) => ({ label: l, checked: l === effort, disabled, onSelect: () => onEffort(l) })),
              ]
            : []),
          ...(fastSession
            ? [
                { heading: c.speed },
                { label: c.fast, checked: fast, hint: fast ? undefined : c.fastCost, icon: <Zap className="h-3.5 w-3.5" />, onSelect: () => (fast ? void onFast(false) : setAsking(true)) },
              ]
            : []),
        ]}
      />
      <ConfirmDialog open={asking} onOpenChange={setAsking} title={c.fastConfirmTitle} description={c.fastConfirmText} confirmLabel={c.fastConfirm} onConfirm={() => onFast(true)} />
    </>
  );
}
