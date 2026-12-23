import { useMemo, type ReactNode } from "react";
import { useQueries } from "@tanstack/react-query";
import { ChevronDown, Cpu, Settings2 } from "lucide-react";
import { AGENT_IDS, AGENT_NAMES, type AgentId, findProviderMentions, PROVIDER_IDS, providerChoices, providersHinted, type ProviderCatalogEntry, type ProviderChoice, type ProviderMention, type ProviderMessageRef, type ProviderState } from "@forge/protocol";
import { ProviderLogo } from "@/components/providers/ProviderLogo";
import { PROVIDER_TONE } from "@/components/providers/provider-tone";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown";
import { Kbd } from "@/components/ui/misc";
import { call, keys, useRuntimeInfo, useSettings } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import { t } from "@/i18n";

const tm = t.providers.mention;
export type ProviderModel = ProviderState["models"][number];
const NONE: ProviderModel[] = [];

export interface NamedProviders {
  mentions: ProviderMention[];
  choices: ProviderChoice[];
  models: (id: AgentId) => ProviderModel[];
  loading: (id: AgentId) => boolean;
  /** named, but switched off or not set up */
  off: AgentId[];
}

/** Who can be named to take work: everybody ready to use but the one that leads. Nothing of them runs for this. */
export function useNameableProviders(lead: AgentId): AgentId[] {
  const providers = useSettings().data?.providers;
  return useMemo(() => AGENT_IDS.filter((id) => id !== lead && (id === "claude" || providers?.[id].enabled)), [providers, lead]);
}

/**
 * The providers and models a text names. Only once a word hints at a provider are its models asked for;
 * a text without one costs nothing.
 */
export function useNamedProviders(text: string, lead: AgentId): NamedProviders {
  const on = useNameableProviders(lead);
  const hinted = providersHinted(text).filter((id) => id !== lead);
  const asked = AGENT_IDS.filter((id) => on.includes(id) && hinted.includes(id));
  const claudeModels = useRuntimeInfo().data?.models;
  const queries = useQueries({
    queries: PROVIDER_IDS.map((id) => ({
      queryKey: keys.providerModels(id),
      queryFn: () => call("providers.models", { provider: id }),
      enabled: asked.includes(id),
      staleTime: 60 * 60_000,
    })),
  });
  const [antigravity, codex] = queries;
  const lists = useMemo(
    () => ({
      antigravity: antigravity?.data ?? NONE,
      codex: codex?.data ?? NONE,
      claude: (claudeModels ?? []).filter((m) => m.value !== "default").map((m): ProviderModel => ({ value: m.value, label: m.displayName, efforts: [], defaultEffort: null })),
    }),
    [antigravity?.data, codex?.data, claudeModels],
  );
  const askedKey = asked.join();
  const mentions = useMemo(() => {
    const catalog: ProviderCatalogEntry[] = AGENT_IDS.filter((id) => askedKey.split(",").includes(id)).map((id) => ({ id, models: lists[id] }));
    return findProviderMentions(text, catalog);
  }, [text, askedKey, lists]);
  const offIds = hinted.filter((id) => !on.includes(id));
  // Its models are unknown while it is off; its own name is enough to say so.
  const off = offIds.length ? providerChoices(findProviderMentions(text, offIds.map((id) => ({ id, models: [] })))).map((c) => c.provider) : [];
  return {
    mentions,
    choices: useMemo(() => providerChoices(mentions), [mentions]),
    models: (id) => lists[id],
    loading: (id) => (id === "claude" ? !claudeModels : (queries[PROVIDER_IDS.indexOf(id)]?.isLoading ?? false)),
    off,
  };
}

/** Color only, nothing that changes the width of a letter: the composer lays this copy under what is typed. */
export function providerMark(label: string, m: ProviderMention): ReactNode {
  const tone = PROVIDER_TONE[m.provider];
  return <span className={cn("rounded-sm", tone.mark, tone.text)}>{label}</span>;
}

/** Writes a model into the text: over the one named so far, else right behind the provider's name. */
export function withModel(text: string, mentions: readonly ProviderMention[], provider: AgentId, label: string | null): { text: string; caret: number } {
  const named = mentions.find((m) => m.provider === provider && m.model);
  const own = mentions.find((m) => m.provider === provider);
  if (!own) return { text, caret: text.length };
  if (named) {
    // A model's full name alone names its provider too: without the model the provider's name stays.
    const insert = label ?? (named === own ? AGENT_NAMES[provider] : "");
    const start = insert ? named.start : text.slice(0, named.start).trimEnd().length;
    return { text: text.slice(0, start) + insert + text.slice(named.end), caret: start + insert.length };
  }
  return label ? { text: `${text.slice(0, own.end)} ${label}${text.slice(own.end)}`, caret: own.end + 1 + label.length } : { text, caret: own.end };
}

/** Models of the provider just named, like the suggested templates: Tab takes one, Enter still sends. */
export function ModelSuggestions({ provider, models, index, onPick }: { provider: AgentId; models: ProviderModel[]; index: number; onPick: (m: ProviderModel) => void }) {
  if (!models.length) return null;
  const tone = PROVIDER_TONE[provider];
  return (
    <div className={cn("absolute bottom-full left-6 z-20 mb-1 w-96 max-w-[calc(100%-3rem)] animate-rise-in overflow-hidden rounded-lg border bg-surface-2 shadow-xl", tone.border)}>
      <div className={cn("flex items-center justify-between gap-3 px-3 py-1.5 text-caption text-muted", tone.head)}>
        <span className="flex min-w-0 items-center gap-1.5">
          <ProviderLogo id={provider} />
          <span className="truncate">{tm.pickModel(AGENT_NAMES[provider])}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-subtle">
          <Kbd>Tab</Kbd> {t.chat.mention.accept}
          <span aria-hidden>·</span>
          <Kbd>Esc</Kbd> {t.chat.mention.hide}
        </span>
      </div>
      <div role="listbox" aria-label={tm.pickModel(AGENT_NAMES[provider])}>
        {models.map((m, i) => (
          <button
            key={m.value}
            type="button"
            role="option"
            aria-selected={i === index}
            onMouseDown={(e) => {
              e.preventDefault();
              onPick(m);
            }}
            className={cn("flex w-full items-center gap-2 px-3 py-1.5 text-left text-small", i === index ? "bg-surface-3" : "hover:bg-surface-3")}
          >
            <Cpu aria-hidden className={cn("h-3.5 w-3.5 shrink-0", tone.text)} />
            <span className="font-medium">{m.label}</span>
            <span className="min-w-0 truncate font-mono text-caption text-subtle">{m.value}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** In the composer: who takes over and with which model, before the message goes out. */
export function ProviderChoiceBar({ named, onModel }: { named: NamedProviders; onModel: (provider: AgentId, label: string | null) => void }) {
  if (!named.choices.length && !named.off.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 pt-1.5">
      {named.choices.map((c) => {
        const tone = PROVIDER_TONE[c.provider];
        const models = named.models(c.provider);
        const label = models.find((m) => m.value === c.model)?.label ?? c.model;
        return (
          <div key={c.provider} className={cn("flex h-8 animate-fade-in items-center gap-2 rounded-md border pl-2.5 pr-1 text-small", tone.border, tone.head)}>
            <ProviderLogo id={c.provider} className="h-4 w-4" />
            <span className="font-semibold">{AGENT_NAMES[c.provider]}</span>
            <DropdownMenu
              align="start"
              header={tm.pickModel(AGENT_NAMES[c.provider])}
              items={[
                { label: t.providers.settings.modelDefault, checked: !c.model, onSelect: () => onModel(c.provider, null) },
                ...models.map((m) => ({ label: m.label, checked: m.value === c.model, onSelect: () => onModel(c.provider, m.label) })),
              ]}
              trigger={
                <button type="button" className="flex h-6 items-center gap-1 rounded-sm px-1.5 text-muted hover:bg-fg/10 hover:text-fg" aria-label={tm.modelOf(AGENT_NAMES[c.provider])}>
                  {named.loading(c.provider) ? tm.loadingModels : (label ?? tm.anyModel)}
                  <ChevronDown className="h-3 w-3" />
                </button>
              }
            />
          </div>
        );
      })}
      {named.off.map((id) => (
        <div key={id} className="flex h-8 animate-fade-in items-center gap-2 rounded-md border border-border bg-surface-2 pl-2.5 pr-1 text-small text-muted">
          <ProviderLogo id={id} className="h-4 w-4 opacity-60" />
          <span>{tm.isOff(AGENT_NAMES[id])}</span>
          <Button size="sm" variant="ghost" className="h-6 px-2" onClick={() => useUi.getState().openSettings("providers")}>
            <Settings2 className="h-3.5 w-3.5" /> {tm.setUp}
          </Button>
        </div>
      ))}
    </div>
  );
}

/** Under a sent message: who got the work, as recorded when it went out. */
export function ProviderRefs({ refs }: { refs: ProviderMessageRef[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {refs.map((r) => {
        const tone = PROVIDER_TONE[r.provider];
        return (
          <div key={r.provider} className={cn("flex h-8 items-center gap-2 rounded-md border px-2.5 text-small leading-none", tone.border, tone.head)}>
            <ProviderLogo id={r.provider} className="h-4 w-4" />
            <span className="font-semibold">{AGENT_NAMES[r.provider]}</span>
            {r.label && (
              <span className={cn("flex items-center gap-1 border-l border-fg/10 pl-2", tone.text)}>
                <Cpu aria-hidden className="h-3.5 w-3.5" /> {r.label}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
