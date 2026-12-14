import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { STATS_PAGE_URL } from "@forge/protocol";
import { call, keys, useSettings } from "@/lib/queries";
import { openExternal } from "@/lib/native";
import { errorMessage } from "@/lib/rpc";
import { toast } from "@/stores/toast";
import { useUi } from "@/stores/ui";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { t } from "@/i18n";

const tu = t.setup.usageStats;

/**
 * Tells once about the anonymous usage statistics, after the setup assistant and the sync question.
 * They are on by default (DEFAULT_SETTINGS.usageStats); closing shows this again on the next start.
 * Switching off is a full button of its own, and an earlier "no" stays stored as usageStats false.
 */
export function UsageStatsPrompt() {
  const s = useSettings().data;
  const wizard = useUi((u) => u.setupWizard);
  const [later, setLater] = useState(false);
  if (!s || !s.setupDone || !s.syncAsked || s.usageStatsAsked || wizard || later) return null;
  return <Prompt onLater={() => setLater(true)} />;
}

function Prompt({ onLater }: { onLater: () => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<boolean | null>(null);
  const answer = async (usageStats: boolean) => {
    setBusy(usageStats);
    try {
      qc.setQueryData(keys.settings, await call("settings.update", { usageStats, usageStatsAsked: true }));
    } catch (e) {
      toast.error(tu.notSaved, errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onLater()}
      title={tu.title}
      description={tu.description}
      className="w-150"
      bodyClassName="flex flex-col gap-3 text-body"
      footer={
        <>
          <Button variant="ghost" onClick={() => void answer(false)} loading={busy === false} disabled={busy !== null}>
            {tu.turnOff}
          </Button>
          <Button variant="primary" onClick={() => void answer(true)} loading={busy === true} disabled={busy !== null}>
            {tu.keepOn}
          </Button>
        </>
      }
    >
      <div>
        <div className="mb-1 font-semibold">{tu.sentTitle}</div>
        <p className="text-muted">{tu.sent}</p>
      </div>
      <div>
        <div className="mb-1 font-semibold">{tu.notSentTitle}</div>
        <p className="text-muted">{tu.notSent}</p>
      </div>
      <p>{tu.why}</p>
      <p className="text-small text-muted">
        {tu.fineprint}{" "}
        <a
          href={STATS_PAGE_URL}
          onClick={(e) => {
            e.preventDefault();
            void openExternal(STATS_PAGE_URL);
          }}
          className="underline hover:text-fg"
        >
          {tu.viewTotals}
        </a>
      </p>
    </Dialog>
  );
}
