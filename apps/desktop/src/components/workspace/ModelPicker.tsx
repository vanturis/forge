import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import * as P from "@radix-ui/react-popover";
import { Check, ChevronDown, Search, Zap } from "lucide-react";
import { AGENT_NAMES, type AgentId } from "@forge/protocol";
import { AgentMark } from "@/lib/agents";
import type { ModelOption } from "@/lib/models";
import { POPPER_MOTION } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/i18n";
import type { FastModeState } from "./FastMode";
import { DEFAULT_MODEL, type OtherAgent } from "./useModelChoice";

interface Entry {
  agent: AgentId;
  option: ModelOption;
}

/**
 * Who answers: a button with the provider's mark and the model, behind it a searchable list. With more
 * than one provider a rail on the left leads through them; a search looks through all of them at once.
 * `footer` stands below the list (effort and Fast Mode).
 */
export function ModelPicker({
  agent,
  others,
  onAgent,
  onOpen,
  label,
  models,
  model,
  onModel,
  disabled,
  fast = null,
  footer,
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
  /** program and model stay as they are while the session works */
  disabled: boolean;
  /** shown on the button while it is on; its switch is part of `footer` */
  fast?: FastModeState | null;
  footer?: ReactNode;
}) {
  const c = t.chat.composer;
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [shownAgent, setShownAgent] = useState(agent);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const agents = [agent, ...others.map((o) => o.agent)];
  const at = agents.includes(shownAgent) ? shownAgent : agent;
  const optionsOf = (a: AgentId): ModelOption[] | null => {
    if (a === agent) return models;
    const list = others.find((o) => o.agent === a)?.models;
    return list ? [{ value: DEFAULT_MODEL, label: c.defaultModel }, ...list] : null;
  };
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const groups = (words.length ? agents : [at]).map((a) => ({
    agent: a,
    options: optionsOf(a)?.filter((o) => words.every((w) => `${AGENT_NAMES[a]} ${o.label} ${o.value} ${o.description ?? ""}`.toLowerCase().includes(w))) ?? null,
  }));
  const shown: Entry[] = groups.flatMap((g) => (g.options ?? []).map((option) => ({ agent: g.agent, option })));
  const active = Math.min(index, shown.length - 1);

  const show = (a: AgentId) => {
    setShownAgent(a);
    setQuery("");
    setIndex(a === agent ? Math.max(0, models.findIndex((o) => o.value === model)) : 0);
  };
  const change = (o: boolean) => {
    setOpen(o);
    if (!o) return;
    onOpen();
    show(agent);
  };
  const pick = ({ agent: a, option }: Entry) => {
    if (disabled) return;
    setOpen(false);
    const value = option.value === DEFAULT_MODEL ? null : option.value;
    if (a !== agent) onAgent(a, value);
    else if (option.value !== model) onModel(value);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Tab" && !e.shiftKey && agents.length > 1 && !words.length) {
      e.preventDefault();
      show(agents[(agents.indexOf(at) + 1) % agents.length]!);
    } else if (!shown.length) {
      return;
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((active + (e.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length);
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      pick(shown[active]!);
    }
  };

  let row = -1;
  return (
    <P.Root open={open} onOpenChange={change}>
      <P.Trigger asChild>
        <button
          type="button"
          aria-label={`${c.model}: ${agent === "claude" ? "" : `${AGENT_NAMES[agent]}, `}${label}${fast?.on ? `, ${c.fast}` : ""}`}
          title={fast?.on ? `${c.model}\n${fast.note}` : c.model}
          className="flex h-8 min-w-0 shrink-0 items-center gap-1.5 rounded-md px-2 text-small font-medium text-fg transition-colors hover:bg-surface-3 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent data-[state=open]:bg-surface-3"
        >
          <AgentMark agent={agent} size={15} />
          <span className="hidden max-w-40 truncate @2xl/composer:inline">{label}</span>
          {fast?.on && <Zap aria-hidden className={cn("h-3.5 w-3.5 shrink-0", fast.held ? "text-warning" : "text-accent")} />}
          <ChevronDown aria-hidden className={cn("h-3.5 w-3.5 shrink-0 text-muted transition-transform duration-200", open && "rotate-180")} />
        </button>
      </P.Trigger>
      <P.Portal>
        <P.Content align="end" sideOffset={8} collisionPadding={8} className={cn("z-50 flex overflow-hidden rounded-xl border border-border bg-surface-2 shadow-xl", agents.length > 1 ? "w-88" : "w-76", POPPER_MOTION)}>
          {agents.length > 1 && (
            <div role="tablist" aria-orientation="vertical" aria-label={c.leads} className="flex shrink-0 flex-col gap-1 border-r border-border p-1.5">
              {agents.map((a) => (
                <button
                  key={a}
                  type="button"
                  role="tab"
                  aria-selected={a === at && !words.length}
                  aria-label={AGENT_NAMES[a]}
                  title={AGENT_NAMES[a]}
                  onClick={() => show(a)}
                  className={cn("grid h-9 w-9 place-items-center rounded-md transition-[background-color,opacity]", a === at && !words.length ? "bg-surface-3" : "opacity-55 hover:bg-surface-3 hover:opacity-100")}
                >
                  <AgentMark agent={a} size={18} />
                </button>
              ))}
            </div>
          )}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="line-b flex items-center gap-2 px-3.5">
              <Search aria-hidden className="h-3.5 w-3.5 shrink-0 text-subtle" />
              <input
                autoFocus
                role="combobox"
                aria-expanded
                aria-controls={listId}
                aria-activedescendant={shown.length ? `${listId}-${active}` : undefined}
                aria-label={c.modelSearch}
                placeholder={c.modelSearch}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setIndex(0);
                }}
                onKeyDown={onKeyDown}
                className="h-10 min-w-0 flex-1 bg-transparent text-body text-fg placeholder:text-subtle focus:outline-none focus-visible:outline-none"
              />
            </div>
            <div id={listId} role="listbox" aria-label={c.model} className="max-h-72 min-h-40 overflow-y-auto p-1.5">
              {groups.map((g) =>
                g.options && !g.options.length ? null : (
                  <div key={g.agent} role="group" aria-label={AGENT_NAMES[g.agent]}>
                    <div aria-hidden className="flex items-center gap-2 px-2.5 pb-1 pt-1.5 text-small">
                      <AgentMark agent={g.agent} size={14} />
                      <span className="font-semibold text-fg">{AGENT_NAMES[g.agent]}</span>
                    </div>
                    {!g.options && <ModelsSkeleton />}
                    {g.options?.map((o, n) => {
                      const i = ++row;
                      const chosen = g.agent === agent && o.value === model;
                      return (
                        <div key={o.value}>
                          {o.section && o.section !== g.options![n - 1]?.section && <div className="px-2.5 pb-1 pt-2.5 text-caption text-subtle">{o.section}</div>}
                          <button
                            id={`${listId}-${i}`}
                            type="button"
                            role="option"
                            tabIndex={-1}
                            aria-selected={chosen}
                            aria-disabled={disabled || undefined}
                            title={o.description || undefined}
                            ref={i === active ? (el) => el?.scrollIntoView?.({ block: "nearest" }) : undefined}
                            onMouseMove={() => i !== active && setIndex(i)}
                            onClick={() => pick({ agent: g.agent, option: o })}
                            className={cn("flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-left text-body", i === active && "bg-surface-3", disabled && !chosen && "opacity-45")}
                          >
                            <span className={cn("min-w-0 flex-1 truncate text-fg", chosen && "font-semibold")}>{o.label}</span>
                            {chosen && <Check aria-hidden className="h-3.5 w-3.5 shrink-0 text-accent" />}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ),
              )}
              {!shown.length && groups.every((g) => g.options) && <p className="px-2.5 py-2 text-small text-subtle">{c.modelNone}</p>}
            </div>
            {disabled && <p className="line-t px-4 py-2 text-caption text-subtle">{c.modelLocked}</p>}
            {footer && <div className="line-t p-2.5">{footer}</div>}
          </div>
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}

function ModelsSkeleton() {
  return (
    <div role="status" aria-label={t.chat.composer.loadingModels}>
      {["w-28", "w-36", "w-24"].map((w) => (
        <div key={w} className="flex h-8 items-center px-2.5">
          <Skeleton className={cn("h-3", w)} />
        </div>
      ))}
    </div>
  );
}
