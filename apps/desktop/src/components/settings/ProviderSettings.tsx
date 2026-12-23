import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleDashed, Download, ExternalLink, ImagePlus, LogIn, LogOut, RefreshCw, TriangleAlert } from "lucide-react";
import { IMAGES_PER_DAY_CHOICES, PROVIDER_IDS, PROVIDER_NAMES, PROVIDER_VENDORS, type MethodName, type ParamsOf, type ProviderId, type ProviderState, type Settings } from "@forge/protocol";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorBanner, Spinner } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { FormRowsSkeleton } from "@/components/ui/skeleton";
import { ProviderLogo, ProviderTile } from "@/components/providers/ProviderLogo";
import { openExternal } from "@/lib/native";
import { call, keys, useProviders } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { useImageDialog } from "@/stores/image-dialog";
import { toast } from "@/stores/toast";
import { Group, Row, SwitchRow } from "./layout";
import { t } from "@/i18n";

const tp = t.providers.settings;
const AUTO = "auto";

type SetupMethod = Extract<MethodName, "providers.install" | "providers.login" | "providers.cancelSetup" | "providers.logout">;

export function ProviderSettings({ s, save }: { s: Settings; save: (patch: Partial<Settings>) => Promise<boolean> }) {
  const providers = useProviders();
  const qc = useQueryClient();
  const [checking, setChecking] = useState(false);
  const refresh = async () => {
    setChecking(true);
    try {
      qc.setQueryData(keys.providers, await call("providers.list", { refresh: true }));
    } catch (e) {
      toast.error(tp.unknown, errorMessage(e));
    } finally {
      setChecking(false);
    }
  };
  const perDay = [...new Set([...IMAGES_PER_DAY_CHOICES, s.imagesPerDay])];
  return (
    <>
      {PROVIDER_IDS.map((id, i) => {
        const state = providers.data?.find((p) => p.id === id);
        return (
          <Group
            key={id}
            title={
              <span className="flex items-center gap-2.5">
                <ProviderTile id={id} /> {PROVIDER_NAMES[id]}
              </span>
            }
            description={i === 0 ? tp.description : undefined}
            action={
              <Button size="icon-sm" variant="ghost" onClick={() => void refresh()} loading={checking} aria-label={tp.refresh} title={tp.refresh}>
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            }
          >
            {state ? <ProviderRows p={state} /> : providers.isError ? <div className="p-4"><ErrorBanner>{errorMessage(providers.error)}</ErrorBanner></div> : <FormRowsSkeleton rows={3} />}
          </Group>
        );
      })}
      <Group
        title={tp.imagesTitle}
        description={tp.imagesDescription}
        action={
          <Button size="sm" variant="outline" onClick={() => useImageDialog.getState().show()}>
            <ImagePlus className="h-3.5 w-3.5" /> {tp.openDialog}
          </Button>
        }
      >
        <Row label={tp.imageProvider} description={tp.imageProviderDescription}>
          <Select<ProviderId | typeof AUTO>
            value={s.imageProvider ?? AUTO}
            onChange={(v) => void save({ imageProvider: v === AUTO ? null : v })}
            className="w-64"
            options={[{ value: AUTO, label: tp.imageProviderAuto }, ...PROVIDER_IDS.map((id) => ({ value: id, label: PROVIDER_NAMES[id], icon: <ProviderLogo id={id} /> }))]}
            aria-label={tp.imageProvider}
          />
        </Row>
        <Row label={tp.perDay} description={tp.perDayDescription}>
          <Select value={String(s.imagesPerDay)} onChange={(v) => void save({ imagesPerDay: Number(v) })} className="w-64" options={perDay.map((n) => ({ value: String(n), label: tp.perDayValue(n) }))} aria-label={tp.perDay} />
        </Row>
      </Group>
    </>
  );
}

function ProviderRows({ p }: { p: ProviderState }) {
  const qc = useQueryClient();
  const name = PROVIDER_NAMES[p.id];
  const vendor = PROVIDER_VENDORS[p.id];
  const put = (next: ProviderState) => qc.setQueryData<ProviderState[]>(keys.providers, (cur) => cur?.map((x) => (x.id === next.id ? next : x)));
  const act = async (method: SetupMethod) => {
    try {
      put(await call(method, { provider: p.id }));
    } catch (e) {
      toast.error(name, errorMessage(e));
    }
  };
  const configure = async (patch: Omit<ParamsOf<"providers.configure">, "provider">) => {
    try {
      put(await call("providers.configure", { provider: p.id, ...patch }));
      toast.saved();
    } catch (e) {
      toast.error(tp.failed, errorMessage(e));
    }
  };
  const busy = p.setup.phase === "running";
  const installing = busy && p.setup.task === "install";
  const signingIn = busy && p.setup.task === "login";
  const failed = p.setup.phase === "error";
  const cancel = (
    <Button size="sm" variant="ghost" onClick={() => void act("providers.cancelSetup")}>
      {tp.cancel}
    </Button>
  );

  return (
    <>
      <div className="flex flex-col gap-2.5 px-4 py-3.5">
        <div className="flex min-h-7 flex-wrap items-center gap-3 text-body">
          {busy ? (
            <Spinner className="text-accent" />
          ) : p.loggedIn ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />
          ) : p.path && p.loggedIn === null ? (
            <TriangleAlert className="h-5 w-5 shrink-0 text-warning" />
          ) : (
            <CircleDashed className="h-5 w-5 shrink-0 text-subtle" />
          )}
          <div className="min-w-0 flex-1">
            <div>{installing ? tp.installing : signingIn ? tp.waiting : !p.path ? tp.notInstalled : p.loggedIn === null ? tp.unknown : p.loggedIn ? tp.ready(p.version) : tp.notSignedIn}</div>
            {!busy && !p.loggedIn && <div className="text-small text-muted">{!p.path ? tp.installHint(vendor) : p.loggedIn === false ? tp.signInHint : null}</div>}
          </div>
          <div className="flex shrink-0 gap-1">
            {busy ? (
              <>
                {signingIn && p.setup.url && (
                  <Button size="sm" variant="ghost" onClick={() => void openExternal(p.setup.url!)}>
                    <ExternalLink className="h-3.5 w-3.5" /> {tp.openPage}
                  </Button>
                )}
                {cancel}
              </>
            ) : !p.path ? (
              <Button size="sm" variant="primary" onClick={() => void act("providers.install")}>
                <Download className="h-3.5 w-3.5" /> {tp.install}
              </Button>
            ) : p.loggedIn ? (
              <Button size="sm" variant="ghost" onClick={() => void act("providers.logout")}>
                <LogOut className="h-3.5 w-3.5" /> {tp.signOut}
              </Button>
            ) : (
              <Button size="sm" variant="primary" onClick={() => void act("providers.login")}>
                <LogIn className="h-3.5 w-3.5" /> {tp.signIn}
              </Button>
            )}
          </div>
        </div>
        {failed && <ErrorBanner title={p.setup.task === "login" ? tp.signInFailed : tp.installFailed}>{p.setup.message}</ErrorBanner>}
        {(installing || (failed && p.setup.task === "install")) && p.setup.log.length > 0 && (
          <pre className="max-h-40 w-full overflow-auto rounded-md bg-bg p-2 font-mono text-caption text-muted">{p.setup.log.slice(-12).join("\n")}</pre>
        )}
        {/* What switching on means has to be visible before the click, not behind an "i". */}
        <p className="text-small text-muted">
          {tp.dataNote(vendor)} {tp.planNote[p.id]}
        </p>
      </div>
      <SwitchRow label={tp.enabled(name)} checked={p.enabled} disabled={!p.enabled && !p.loggedIn} onChange={(enabled) => void configure({ enabled })} />
      {p.path && (
        <Row label={tp.model} description={tp.modelDescription}>
          <Select
            value={p.model ?? AUTO}
            onChange={(v) => void configure({ model: v === AUTO ? null : v })}
            className="w-64"
            options={[{ value: AUTO, label: tp.modelDefault }, ...p.models, ...(p.model && !p.models.some((m) => m.value === p.model) ? [{ value: p.model, label: p.model }] : [])]}
            aria-label={tp.model}
          />
        </Row>
      )}
      <PathRow key={p.id} id={p.id} onSave={(path) => void configure({ path })} />
    </>
  );
}

/** Saved when the field is left or with Enter, so a half-typed path is never used. */
function PathRow({ id, onSave }: { id: ProviderId; onSave: (path: string | null) => void }) {
  const qc = useQueryClient();
  const saved = qc.getQueryData<Settings>(keys.settings)?.providers[id].path ?? "";
  const [draft, setDraft] = useState(saved);
  const commit = () => {
    if (draft.trim() !== saved) onSave(draft.trim() || null);
  };
  return (
    <Row label={tp.path} description={tp.pathDescription}>
      <Input value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} placeholder={tp.pathPlaceholder} aria-label={tp.path} className="w-64 font-mono text-small" />
    </Row>
  );
}
