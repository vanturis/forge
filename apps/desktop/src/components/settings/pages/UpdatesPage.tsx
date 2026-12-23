import { AppUpdateSettings } from "@/components/layout/AppUpdate";
import { InstallRepairSettings } from "@/components/layout/InstallRepair";
import { supportsFullInstall } from "@/lib/app-install";
import { DevChannelSettings } from "../DevChannelSettings";
import { Group, SwitchRow } from "../layout";
import type { PageProps } from "../sections";
import { t } from "@/i18n";

const sv = t.views.settings;

export function UpdatesPage({ s, save }: PageProps) {
  return (
    <>
      <Group title={sv.updatesTitle}>
        <div className="px-4 py-3.5">
          <AppUpdateSettings />
        </div>
        <SwitchRow
          label={sv.autoUpdateLabel}
          description={sv.autoUpdateDescription}
          checked={s.updateChecks}
          onChange={(v) => void save({ updateChecks: v })}
        />
        <DevChannelSettings s={s} save={save} />
      </Group>
      {supportsFullInstall && (
        <Group title={sv.installationTitle} description={sv.installationDescription}>
          <div className="px-4 py-3.5">
            <InstallRepairSettings />
          </div>
        </Group>
      )}
    </>
  );
}
