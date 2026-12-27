import { enabledAgents } from "@forge/protocol";
import { CalendarDays, Gauge } from "lucide-react";
import { DailyReport } from "@/components/report/DailyReport";
import { TabBar } from "@/components/ui/tabs";
import { ProviderUsageGroups } from "@/components/usage/ProviderUsage";
import { useUi } from "@/stores/ui";
import { Group, SwitchRow } from "../layout";
import type { PageProps } from "../sections";
import { UsageSettings } from "../UsageSettings";
import { t } from "@/i18n";

const sv = t.views.settings;

/** What the plans still give, and what was done with them on a day. */
export function UsagePage(props: PageProps) {
  const tab = useUi((u) => u.usageTab);
  const setTab = useUi((u) => u.setUsageTab);
  return (
    <>
      <TabBar
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "limits", label: sv.usageTabs.limits, icon: <Gauge className="h-3.5 w-3.5" /> },
          { value: "report", label: sv.usageTabs.report, icon: <CalendarDays className="h-3.5 w-3.5" /> },
        ]}
      />
      {tab === "report" ? <DailyReport /> : <Limits {...props} />}
    </>
  );
}

function Limits({ s, save }: PageProps) {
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
