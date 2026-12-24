import { enabledAgents } from "@forge/protocol";
import { ProviderUsageGroups } from "@/components/usage/ProviderUsage";
import { Group, SwitchRow } from "../layout";
import type { PageProps } from "../sections";
import { UsageSettings } from "../UsageSettings";
import { t } from "@/i18n";

const sv = t.views.settings;

export function UsagePage({ s, save }: PageProps) {
  return (
    <>
      {enabledAgents(s).includes("claude") && <UsageSettings />}
      <ProviderUsageGroups />
      <Group title={sv.atLimitTitle}>
        <SwitchRow
          label={sv.autoContinueLabel}
          description={sv.autoContinueDescription}
          checked={s.autoContinueAfterLimit}
          onChange={(v) => void save({ autoContinueAfterLimit: v })}
        />
        <SwitchRow
          label={sv.limitWarningsLabel}
          description={sv.limitWarningsDescription}
          checked={s.limitWarnings}
          onChange={(v) => void save({ limitWarnings: v })}
        />
      </Group>
    </>
  );
}
