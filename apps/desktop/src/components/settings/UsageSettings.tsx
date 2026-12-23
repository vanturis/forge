import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { refreshUsage, useUsage } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { UsageWindows, UsageWindowsSkeleton, usageItems, usageUnavailableText } from "@/components/usage/UsageWindows";
import { Badge } from "@/components/ui/misc";
import { ClaudeMark } from "@/components/workspace/ClaudeMark";
import { planLabel } from "@/lib/utils";
import { contextItems } from "@/lib/context-menu";
import { t } from "@/i18n";
import { Group } from "./layout";

/** Plan usage per window with the limit forecast (Settings → Usage). */
export function UsageSettings() {
  const qc = useQueryClient();
  const usage = useUsage();
  const plan = usage.data ? planLabel(usage.data) : null;
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    setBusy(true);
    await refreshUsage(qc);
    setBusy(false);
  };
  return (
    <Group
      title={
        <span className="flex items-center gap-2">
          <ClaudeMark size={16} /> Claude Code {plan && <Badge>{plan}</Badge>}
        </span>
      }
      description={t.settings.usage.description}
      action={
        <Button size="sm" variant="ghost" loading={busy} onClick={() => void refresh()}>
          <RefreshCw className="h-3.5 w-3.5" /> {t.settings.usage.refresh}
        </Button>
      }
    >
      <div className="p-4" onContextMenu={contextItems(() => usageItems(qc))}>
        {!usage.data ? (
          <UsageWindowsSkeleton windows={3} />
        ) : usage.data.available ? (
          <UsageWindows usage={usage.data} />
        ) : (
          <div className="text-body text-muted">{usageUnavailableText(usage.data)}</div>
        )}
      </div>
    </Group>
  );
}
