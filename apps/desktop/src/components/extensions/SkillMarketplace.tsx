import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Import, PackageSearch, RefreshCw, Search, SlidersHorizontal, Store, Trash2 } from "lucide-react";
import { AGENT_FEATURES, type AgentId, type MarketplacePlugin } from "@forge/protocol";
import { call } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import { contextItems } from "@/lib/context-menu";
import { toast } from "@/stores/toast";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { LoadError } from "@/components/ui/load-error";
import { Badge, EmptyState, LabelWithInfo } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { locale, t } from "@/i18n";

import { MarketplacesDialog } from "./MarketplacesDialog";
import { PluginOptionsDialog } from "./PluginOptionsDialog";
import { agentText } from "@/lib/agents";
import { useDebouncedValue } from "@/lib/timing-hooks";
import { extensionKeys } from "./sections";
import { MARKETPLACE_LABEL, matchPlugins, type PluginShow as Show } from "./plugins";

const m = t.extensions.marketplace;
/** more rows make typing in the search field sluggish; the search narrows it down */
const MAX_ROWS = 150;
const IMPORT = "import";
const FROM = "from";

/**
 * Plugins of Claude Code, Codex or Antigravity; they bring their skills along. Installed globally. Codex asks
 * its catalog for what is typed, Antigravity has none and installs from an address or a folder.
 */
export function SkillMarketplace({ agent = "claude" }: { agent?: AgentId }) {
  const qc = useQueryClient();
  const PLUGINS_KEY = extensionKeys.plugins(agent);
  const claude = agent === "claude";
  const say = (text: string) => agentText(text, agent);
  const catalog = useQuery({ queryKey: PLUGINS_KEY, queryFn: () => call("plugins.catalog", { agent }), staleTime: 10 * 60_000 });
  const [query, setQuery] = useState("");
  const [marketplace, setMarketplace] = useState("all");
  const { plugins } = AGENT_FEATURES[agent];
  const [show, setShow] = useState<Show>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [removing, setRemoving] = useState<MarketplacePlugin | null>(null);
  const [configuring, setConfiguring] = useState<MarketplacePlugin | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);

  const asked = useDebouncedValue(query.trim(), 400);
  const search = useQuery({ queryKey: [...PLUGINS_KEY, "search", asked], queryFn: () => call("plugins.search", { agent, query: asked }), enabled: plugins === "search" && asked.length >= 2, staleTime: 5 * 60_000 });
  const searching = plugins === "search" && query.trim().length >= 2 && (asked !== query.trim() || search.isLoading);

  const list = useMemo(() => {
    if (!catalog.data || !search.data) return catalog.data;
    const known = new Set(catalog.data.map((p) => p.id));
    return [...catalog.data, ...search.data.filter((p) => !known.has(p.id))];
  }, [catalog.data, search.data]);
  const marketplaces = useMemo(() => [...new Set((list ?? []).map((p) => p.marketplace))].sort(), [list]);
  // What the catalog found it found by more than name and description.
  const found = useMemo(() => new Set((asked === query.trim() ? search.data : undefined)?.map((p) => p.id)), [search.data, asked, query]);
  const matches = useMemo(() => (list ?? []).filter((p) => (found.has(p.id) && show === "all" && marketplace === "all") || matchPlugins([p], query, marketplace, show).length > 0), [list, found, query, marketplace, show]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      qc.setQueryData(PLUGINS_KEY, await call("plugins.catalog", { refresh: true, agent }));
    } catch (e) {
      toast.error(m.notRefreshed, errorMessage(e));
    } finally {
      setRefreshing(false);
    }
  };

  const install = async (p: MarketplacePlugin) => {
    setBusy(p.id);
    try {
      qc.setQueryData(PLUGINS_KEY, await call("plugins.install", { id: p.id, agent }));
      void qc.invalidateQueries({ queryKey: ["docs", "skill"] });
      toast.success(m.installed(p.name), m.installedHint);
    } catch (e) {
      toast.error(m.notInstalled(p.name), errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const update = async (p: MarketplacePlugin) => {
    setBusy(p.id);
    try {
      qc.setQueryData(PLUGINS_KEY, await call("plugins.update", { id: p.id }));
      toast.success(m.updated(p.name));
    } catch (e) {
      toast.error(m.notUpdated(p.name), errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const importClaude = async () => {
    setBusy(IMPORT);
    try {
      qc.setQueryData(PLUGINS_KEY, await call("plugins.import", { agent }));
      toast.success(m.imported);
    } catch (e) {
      toast.error(m.notImported, errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const installFrom = async (target: string): Promise<boolean> => {
    setBusy(FROM);
    try {
      qc.setQueryData(PLUGINS_KEY, await call("plugins.installFrom", { agent, target }));
      toast.success(m.installed(target), m.installedHint);
      return true;
    } catch (e) {
      toast.error(m.notInstalled(target), errorMessage(e));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const setEnabled = async (p: MarketplacePlugin, enabled: boolean) => {
    setBusy(p.id);
    try {
      qc.setQueryData(PLUGINS_KEY, await call("plugins.setEnabled", { id: p.id, enabled, agent }));
      void qc.invalidateQueries({ queryKey: ["docs", "skill"] });
      toast.success(enabled ? m.enabled(p.name) : m.disabled(p.name), m.newSessions);
    } catch (e) {
      toast.error(enabled ? m.notEnabled(p.name) : m.notDisabled(p.name), errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="rounded-xl border border-border bg-surface shadow-sm p-4">
      <div className="mb-3 flex items-center justify-between gap-4">
        <LabelWithInfo info={m.info}>
          <span className="text-small text-muted">{claude ? m.intro : m.introOther[agent]}</span>
        </LabelWithInfo>
        <div className="flex shrink-0 gap-1">
          {plugins === "source" ? (
            <Button size="sm" variant="ghost" onClick={() => void importClaude()} loading={busy === IMPORT} disabled={busy !== null}>
              <Import className="h-3.5 w-3.5" /> {m.importClaude}
            </Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setSourcesOpen(true)}>
              <Store className="h-3.5 w-3.5" /> {m.manageSources}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => void refresh()} loading={refreshing} disabled={catalog.isLoading}>
            <RefreshCw className="h-3.5 w-3.5" /> {m.refresh}
          </Button>
        </div>
      </div>

      {plugins === "source" && <InstallFrom busy={busy === FROM} onInstall={installFrom} />}
      <div className="mb-3 flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-subtle" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={plugins === "search" ? m.searchCodex : plugins === "source" ? m.searchInstalled : m.searchPlaceholder} className="pl-8" aria-label={m.searchAria} autoFocus />
        </div>
        <Select<string>
          value={marketplace}
          onChange={setMarketplace}
          className="w-44"
          aria-label={m.marketplaceAria}
          options={[{ value: "all", label: m.allMarketplaces }, ...marketplaces.map((id) => ({ value: id, label: MARKETPLACE_LABEL[id] ?? id, description: id }))]}
        />
        <Select<Show>
          value={show}
          onChange={setShow}
          className="w-36"
          aria-label={m.showAria}
          options={[
            { value: "all", label: m.all },
            { value: "installed", label: m.installedFilter },
          ]}
        />
      </div>

      {catalog.isLoading && (
        <SkeletonRegion label={m.loading} className="divide-y divide-border rounded-lg border border-border">
          {[25, 35, 20, 30, 40, 25].map((w, i) => (
            <div key={i} className="flex items-start gap-3 px-3 py-2.5">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex h-5 items-center gap-1.5">
                  <Skeleton className="h-3" style={{ width: `${w}%` }} />
                  <Skeleton className="h-5 w-24 rounded-full" />
                  <Skeleton className="h-2.5 w-24" />
                </div>
                <Skeleton className="h-2.5" style={{ width: `${w + 45}%` }} />
              </div>
              <Skeleton className="h-7 w-28 shrink-0" />
            </div>
          ))}
        </SkeletonRegion>
      )}
      {catalog.isError && <LoadError query={catalog} title={m.notLoaded} />}
      {search.isError && <LoadError query={search} title={m.notSearched} />}
      {list && !searching && matches.length === 0 && (
        <EmptyState icon={<PackageSearch className="h-8 w-8" />} title={!query && (show === "installed" || !claude) ? m.noneInstalled : m.noMatches} />
      )}
      <ul className={cn("stagger divide-y divide-border rounded-lg border border-border", !matches.length && "hidden")} aria-label={m.listAria}>
        {matches.slice(0, MAX_ROWS).map((p) => (
          <li
            key={p.id}
            className="flex items-start gap-3 px-3 py-2.5"
            onContextMenu={contextItems(() =>
              p.installed
                ? [
                    ...(claude
                      ? [
                          { label: m.settings(p.name), icon: <SlidersHorizontal className="h-3.5 w-3.5" />, onSelect: () => setConfiguring(p) },
                          { label: m.update(p.name), icon: <RefreshCw className="h-3.5 w-3.5" />, onSelect: () => void update(p) },
                        ]
                      : []),
                    { label: m.remove(p.name), icon: <Trash2 className="h-3.5 w-3.5" />, danger: true, onSelect: () => setRemoving(p) },
                  ]
                : [{ label: m.install, icon: <Download className="h-3.5 w-3.5" />, onSelect: () => void install(p) }],
            )}
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-body">
                <span className="font-semibold">{p.name}</span>
                <Badge>{MARKETPLACE_LABEL[p.marketplace] ?? p.marketplace}</Badge>
                {p.installed && <Badge tone={p.enabled === false ? "warning" : "success"}>{p.enabled === false ? m.badgeDisabled : m.badgeInstalled}</Badge>}
                {p.installCount !== null && <span className="text-caption tabular-nums text-subtle">{m.installs(p.installCount, p.installCount.toLocaleString(locale))}</span>}
              </div>
              {p.description && <p className="mt-0.5 line-clamp-2 text-caption text-muted">{p.description}</p>}
            </div>
            {p.installed ? (
              <div className="flex shrink-0 items-center gap-2">
                {claude && (
                  <Button size="icon-sm" variant="ghost" title={m.settings(p.name)} aria-label={m.settings(p.name)} onClick={() => setConfiguring(p)}>
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </Button>
                )}
                <Switch
                  checked={p.enabled !== false}
                  onChange={(v) => void setEnabled(p, v)}
                  label={p.enabled === false ? m.enable(p.name) : m.disable(p.name)}
                  disabled={busy !== null}
                />
                <Button size="sm" variant="danger-ghost" onClick={() => setRemoving(p)} disabled={busy !== null} aria-label={m.remove(p.name)}>
                  <Trash2 className="h-3.5 w-3.5" /> {m.removeButton}
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="secondary" onClick={() => void install(p)} loading={busy === p.id} disabled={busy !== null && busy !== p.id}>
                <Download className="h-3.5 w-3.5" /> {m.install}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {searching && (
        <SkeletonRegion label={m.searching} className={cn("divide-y divide-border rounded-lg border border-border", matches.length > 0 && "mt-2")}>
          {[30, 22, 36].map((w) => (
            <div key={w} className="flex items-start gap-3 px-3 py-2.5">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex h-5 items-center gap-1.5">
                  <Skeleton className="h-3" style={{ width: `${w}%` }} />
                  <Skeleton className="h-5 w-24 rounded-full" />
                </div>
                <Skeleton className="h-2.5" style={{ width: `${w + 40}%` }} />
              </div>
              <Skeleton className="h-7 w-28 shrink-0" />
            </div>
          ))}
        </SkeletonRegion>
      )}
      {matches.length > MAX_ROWS && (
        <p className="mt-2 text-center text-small text-subtle">
          {m.truncated(MAX_ROWS, matches.length.toLocaleString(locale))}
        </p>
      )}

      <PluginOptionsDialog plugin={configuring} onClose={() => setConfiguring(null)} />
      <MarketplacesDialog agent={agent} open={sourcesOpen} onClose={() => setSourcesOpen(false)} />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={m.removeTitle(removing?.name ?? m.pluginFallback)}
        description={say(m.removeDescription)}
        confirmLabel={m.removeConfirm}
        danger
        onConfirm={async () => {
          const p = removing;
          if (!p) return;
          setBusy(p.id);
          try {
            qc.setQueryData(PLUGINS_KEY, await call("plugins.uninstall", { id: p.id, agent }));
            void qc.invalidateQueries({ queryKey: ["docs", "skill"] });
          } catch (e) {
            toast.error(m.notRemoved(p.name), errorMessage(e));
            throw e;
          } finally {
            setBusy(null);
          }
        }}
      />
    </section>
  );
}

/** Antigravity takes a plugin from GitHub, any other address or a folder. */
function InstallFrom({ busy, onInstall }: { busy: boolean; onInstall: (target: string) => Promise<boolean> }) {
  const [target, setTarget] = useState("");
  return (
    <form
      className="mb-3 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (target.trim()) void onInstall(target.trim()).then((ok) => ok && setTarget(""));
      }}
    >
      <Input value={target} onChange={(e) => setTarget(e.target.value)} placeholder={m.fromPlaceholder} aria-label={m.fromPlaceholder} className="font-mono text-small" />
      <Button type="submit" variant="primary" loading={busy} disabled={!target.trim()}>
        <Download className="h-3.5 w-3.5" /> {m.install}
      </Button>
    </form>
  );
}
