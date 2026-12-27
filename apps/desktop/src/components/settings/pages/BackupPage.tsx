import { BackupContents, EarlierStates, LocalBackup } from "../BackupSettings";
import type { PageProps } from "../sections";
import { SyncReset, SyncSettings } from "../SyncSettings";

/** Everything that keeps FORGE's data safe in one place: backups here, the optional sync, and the way back. */
export function BackupPage({ s, save }: PageProps) {
  return (
    <>
      <LocalBackup />
      <SyncSettings s={s} save={save} />
      <EarlierStates s={s} />
      <BackupContents />
      <SyncReset s={s} />
    </>
  );
}
