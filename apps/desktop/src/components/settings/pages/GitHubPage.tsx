import { GitHubVersions } from "../BackupSettings";
import { GitHubSettings } from "../GitHubSettings";
import { GitIdentitySettings } from "../GitIdentitySettings";
import { Group } from "../layout";
import type { PageProps } from "../sections";
import { SyncSettings } from "../SyncSettings";
import { t } from "@/i18n";

const sv = t.views.settings;

/** Everything with GitHub in one place: the account, the sync and the states it left on GitHub. */
export function GitHubPage({ s, save }: PageProps) {
  return (
    <>
      <GitHubSettings />
      <GitIdentitySettings />
      <SyncSettings s={s} save={save} />
      {s.syncEnabled && (
        <Group title={sv.versionsTitle} description={sv.versionsDescription}>
          <div className="p-4">
            <GitHubVersions />
          </div>
        </Group>
      )}
    </>
  );
}
