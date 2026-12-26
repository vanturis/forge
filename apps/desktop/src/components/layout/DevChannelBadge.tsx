import { FlaskConical, Settings2, Undo2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { call, keys, useAppUpdate, useSettings } from "@/lib/queries";
import { contextItems } from "@/lib/context-menu";
import { errorMessage } from "@/lib/rpc";
import { toast } from "@/stores/toast";
import { useUi } from "@/stores/ui";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/misc";
import { RestartNote, sizeLabel, useInstallAction, WaitingNote, waitingItems } from "./AppUpdate";
import { t } from "@/i18n";

const OFFERED = ["available", "downloading", "ready"];

/**
 * Dark red glass pill below the Claude card while FORGE takes its updates from the dev branch;
 * nothing on stable. A new dev build is offered right in it (AppUpdateCard leaves that to the badge).
 */
export function DevChannelBadge() {
  const qc = useQueryClient();
  const openSettings = useUi((s) => s.openSettings);
  const s = useAppUpdate().data;
  const { install, installing, waiting, oldSidecar } = useInstallAction();
  if (!useDevChannelOn()) return null;
  const b = t.layout.devBadge;
  const offer = !oldSidecar && s?.latest && s.channel === "dev" && OFFERED.includes(s.phase) ? s.latest : null;
  const busy = installing || s?.phase === "downloading";
  const toStable = () =>
    call("settings.update", { updateChannel: "stable" })
      .then((next) => qc.setQueryData(keys.settings, next))
      .catch((e: unknown) => toast.error(t.layout.actions.channelFailed, errorMessage(e)));
  const details = offer && s && (
    <div className="flex max-w-64 flex-col gap-1.5 text-small">
      <span>{t.layout.update.devNoticeTitle}</span>
      <span>{t.layout.update.installedLine(s.currentVersion, sizeLabel(offer))}</span>
      {waiting ? <WaitingNote /> : s.installable ? <RestartNote /> : <span>{t.layout.update.devOnly}</span>}
    </div>
  );
  return (
    <div
      onContextMenu={contextItems(() => [
        ...(waiting ? waitingItems() : []),
        { label: b.openSettings, icon: <Settings2 className="h-3.5 w-3.5" />, onSelect: () => openSettings("updates") },
        { label: b.toStable, icon: <Undo2 className="h-3.5 w-3.5" />, onSelect: () => void toStable() },
      ])}
      className="mx-2.5 mb-2.5 flex h-11 items-center gap-2 rounded-xl border border-dev-border/50 bg-dev/40 pl-2 pr-2 text-dev-fg transition-colors duration-120 hover:border-dev-border/80"
    >
      <button type="button" title={b.title} onClick={() => openSettings("updates")} className="flex min-w-0 flex-1 items-center gap-2.5 text-left text-body focus-visible:outline-none">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-dev-border/35">
          <FlaskConical className="h-3.5 w-3.5" />
        </span>
        {offer ? (
          <Tooltip content={details}>
            <span className="min-w-0 truncate">{waiting ? t.layout.update.waiting : b.update(offer.version.replace(/-dev$/, ""))}</span>
          </Tooltip>
        ) : (
          <span className="min-w-0 truncate">{b.label}</span>
        )}
      </button>
      {offer && s?.installable ? (
        <Button size="sm" variant="primary" className="h-7 shrink-0 px-3" loading={busy} onClick={() => void install()}>
          {busy ? (s.phase === "downloading" ? t.layout.update.loadingShort : t.layout.update.installingShort) : waiting ? t.layout.update.restartNow : t.layout.update.install}
        </Button>
      ) : (
        <span className="mr-1 shrink-0 font-mono text-caption text-dev-fg/60">dev</span>
      )}
    </div>
  );
}

/** Whether FORGE takes its updates from the dev branch. */
export function useDevChannelOn(): boolean {
  return useSettings().data?.updateChannel === "dev";
}
