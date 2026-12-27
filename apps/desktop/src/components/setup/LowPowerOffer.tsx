import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { call, keys, useSettings } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { isSlow, readHardware } from "@/lib/slow-computer";
import { toast } from "@/stores/toast";
import { useUi } from "@/stores/ui";
import { t } from "@/i18n";

const to = t.settings.design.lowPowerOffer;
const OFFERED_KEY = "forge.lowPowerOffered";
/** The start itself keeps a slow computer busy enough. */
const WAIT_MS = 8000;
const SHOWN_MS = 30_000;

/** Offers the low power mode once on a slow computer, after the one-time questions. Kept per computer, like the mode itself. */
export function LowPowerOffer() {
  const qc = useQueryClient();
  const s = useSettings().data;
  const wizard = useUi((u) => u.setupWizard);
  const ready = !!s && s.setupDone && s.syncAsked && s.usageStatsAsked && s.designAsked && !s.lowPower && !wizard;
  useEffect(() => {
    if (!ready || localStorage.getItem(OFFERED_KEY)) return;
    const timer = setTimeout(() => {
      localStorage.setItem(OFFERED_KEY, "true");
      if (!isSlow(readHardware())) return;
      const turnOn = async () => {
        try {
          qc.setQueryData(keys.settings, await call("settings.update", { lowPower: true }));
          toast.success(to.done, to.doneBody);
        } catch (e) {
          toast.error(t.setup.designPrompt.notSaved, errorMessage(e));
        }
      };
      toast.notify({ tone: "info", title: to.title, body: to.body, duration: SHOWN_MS, action: { label: to.action, onClick: () => void turnOn() } });
    }, WAIT_MS);
    return () => clearTimeout(timer);
  }, [ready, qc]);
  return null;
}
